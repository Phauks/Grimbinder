/**
 * Pro friends bought for each other (src/lib/core/payments/gifts.ts), in each account's own
 * storage: what it was given, and what it paid for. No card, name or address is kept.
 */
import type { GivenPlan, WaitingGift } from '../../../src/lib/core/payments/given-plan.ts';
import type { KeptGift, NewGift } from '../../../src/lib/core/payments/gifts.ts';
import { monthsAfter } from '../../../src/lib/core/payments/refunds.ts';
import type { NewNotice } from '../../../src/lib/features/account/notices.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export const GIFT_TABLES = `
	-- What it was given. A row stays once it has ended, so a notice sent again starts nothing.
	CREATE TABLE IF NOT EXISTS gift (
		id TEXT PRIMARY KEY,
		giver_id TEXT NOT NULL,
		giver TEXT NOT NULL,
		months INTEGER NOT NULL,
		at INTEGER NOT NULL,
		-- When it ends; NULL while it waits for the account's other Pro to end.
		until INTEGER,
		told INTEGER NOT NULL DEFAULT 0
	);
	-- What it paid for: its owner sees these, and can have one back for a while.
	CREATE TABLE IF NOT EXISTS gift_given (
		provider TEXT NOT NULL,
		id TEXT NOT NULL,
		to_id TEXT NOT NULL,
		months INTEGER NOT NULL,
		paid_at INTEGER NOT NULL,
		paid INTEGER NOT NULL,
		currency TEXT NOT NULL,
		refunded INTEGER NOT NULL,
		PRIMARY KEY (provider, id)
	);
`;

export type GiftChange =
	| { receive: NewGift; now: number }
	/** Starts the one that has waited longest. Asked only of an account with no other Pro. */
	| { start: true; now: number }
	| { end: string; now: number }
	/** Tells the person of the gift `tell`, once. */
	| { tell: string; now: number }
	| { gave: KeptGift }
	/** This account is gone, and its name goes from what it gave. */
	| { forget: string };

type GiftRow = { id: string; giver: string; months: number; at: number; until: number | null };

const rows = (sql: SqlStorage, where: string, ...values: SqlStorageValue[]) =>
	sql
		.exec<GiftRow>(`SELECT id, giver, months, at, until FROM gift WHERE ${where}`, ...values)
		.toArray();

/** The gift that runs now, as Pro given to the account, and the next one waiting. */
export function giftsOf(
	sql: SqlStorage,
	now: number
): { running?: GivenPlan; waiting?: WaitingGift } {
	const [running] = rows(sql, 'until > ? ORDER BY until DESC', now);
	const [waiting] = rows(sql, 'until IS NULL ORDER BY at, id');
	return {
		...(running && {
			running: { until: running.until, reason: '', at: running.at, from: running.giver }
		}),
		...(waiting && { waiting: { from: waiting.giver, months: waiting.months } })
	};
}

export function changeGift(
	sql: SqlStorage,
	change: GiftChange,
	tell: (notice: NewNotice) => void
): void {
	if ('receive' in change) {
		const { id, giverId, from, months } = change.receive;
		sql.exec(
			'INSERT OR IGNORE INTO gift (id, giver_id, giver, months, at) VALUES (?, ?, ?, ?, ?)',
			id,
			giverId,
			from,
			months,
			change.now
		);
	} else if ('start' in change) {
		const [next] = rows(sql, 'until IS NULL ORDER BY at, id');
		if (!next || giftsOf(sql, change.now).running) return;
		// With a day, as other Pro given free, so nobody loses the hours before it started.
		const until = Math.ceil(monthsAfter(change.now, next.months) / DAY_MS) * DAY_MS;
		sql.exec('UPDATE gift SET until = ? WHERE id = ?', until, next.id);
	} else if ('end' in change) {
		const [ending] = rows(sql, 'id = ? AND (until IS NULL OR until > ?)', change.end, change.now);
		if (!ending) return;
		sql.exec('UPDATE gift SET until = ? WHERE id = ?', change.now, ending.id);
		tell({ at: change.now, action: 'take-pro', from: ending.giver });
	} else if ('tell' in change) {
		const [gift] = rows(sql, 'id = ? AND told = 0', change.tell);
		if (!gift) return;
		sql.exec('UPDATE gift SET told = 1 WHERE id = ?', gift.id);
		const { giver: from, months, until } = gift;
		tell({ at: change.now, action: 'give-pro', from, months, ...(until !== null && { until }) });
	} else if ('gave' in change) {
		const { provider, id, toId, months, paidAt, paid, currency, refunded } = change.gave;
		sql.exec(
			`INSERT OR REPLACE INTO gift_given
			   (provider, id, to_id, months, paid_at, paid, currency, refunded)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			provider,
			id,
			toId,
			months,
			paidAt,
			paid,
			currency,
			refunded
		);
	} else sql.exec("UPDATE gift SET giver_id = '', giver = '' WHERE giver_id = ?", change.forget);
}

/** What the account paid for, the newest first. */
export function giftsGiven(sql: SqlStorage): KeptGift[] {
	return sql
		.exec<KeptGift & Record<string, SqlStorageValue>>(
			`SELECT provider, id, to_id AS toId, months, paid_at AS paidAt, paid, currency, refunded
			 FROM gift_given ORDER BY paid_at DESC`
		)
		.toArray();
}

/** What it was given, for "Download my data". */
export const giftsReceived = (sql: SqlStorage): Omit<GiftRow, 'id'>[] =>
	rows(sql, 'TRUE ORDER BY at').map(({ giver, months, at, until }) => ({
		giver,
		months,
		at,
		until
	}));
