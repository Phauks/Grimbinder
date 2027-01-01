/**
 * Pro friends bought for each other (src/lib/core/payments/gifts.ts), in each account's own
 * storage: what it was given, and what it paid for. No card, name or address is
 * kept: a friend is their account id, and gift-names.ts reads the name when it is shown.
 */
import type { GivenPlan, WaitingGift } from '../../../src/lib/core/payments/given-plan.ts';
import { OWN_SUPPORT, type KeptGift, type NewGift } from '../../../src/lib/core/payments/gifts.ts';
import { monthsAfter } from '../../../src/lib/core/payments/refunds.ts';
import type { NewNotice } from '../../../src/lib/core/protocol/account/notices.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export const GIFT_TABLES = `
	-- What it was given. A row stays once it has ended, so a notice sent again starts nothing.
	CREATE TABLE IF NOT EXISTS gift (
		id TEXT PRIMARY KEY,
		-- Who bought it; '' once their account is gone, '@support' for supporting the app.
		giver_id TEXT NOT NULL,
		months INTEGER NOT NULL,
		at INTEGER NOT NULL,
		-- When it ends; NULL while it waits for the account's other Pro to end.
		until INTEGER,
		told INTEGER NOT NULL DEFAULT 0
	);
	-- What it paid for: its owner sees these, and can have one back for a while. The account is
	-- '@open' for one behind a link (worker/payments/open-gifts.ts).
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
	-- Who each gift it went to pay for is for, by our own id for the order: the payment company is
	-- never told. Dropped once it is paid, or a month later.
	CREATE TABLE IF NOT EXISTS gift_order (
		id TEXT PRIMARY KEY,
		to_id TEXT NOT NULL,
		at INTEGER NOT NULL
	);
`;

export type GiftChange =
	| { receive: NewGift; now: number }
	/** Starts the one that has waited longest. Asked only of an account with no other Pro. */
	| { start: true; now: number }
	| { end: string; now: number }
	/** Tells the person of the gift `tell`, once, with what the friend wrote. */
	| { tell: string; message: string; now: number }
	/** It goes to pay for one. */
	| { order: { id: string; toId: string }; now: number }
	/** It paid for one, by the order. */
	| { gave: KeptGift; order: string }
	/** This account is gone, and goes from what it gave. */
	| { forget: string }
	/** Every gift that is over forgets who gave it. */
	| { over: number };

type GiftRow = { id: string; giver_id: string; months: number; at: number; until: number | null };

const rows = (sql: SqlStorage, where: string, ...values: SqlStorageValue[]) =>
	sql
		.exec<GiftRow>(`SELECT id, giver_id, months, at, until FROM gift WHERE ${where}`, ...values)
		.toArray();

/** Who a gift is from, as it is sent out. */
const giver = ({ giver_id: from }: GiftRow): { from: string; support?: true } =>
	from === OWN_SUPPORT ? { from: '', support: true } : { from };

/** The gift that runs now, as Pro given to the account, and the next one waiting. */
export function giftsOf(
	sql: SqlStorage,
	now: number
): { running?: GivenPlan; waiting?: WaitingGift } {
	const [running] = rows(sql, 'until > ? ORDER BY until DESC', now);
	const [waiting] = rows(sql, 'until IS NULL ORDER BY at, id');
	return {
		...(running && {
			running: { until: running.until, reason: '', at: running.at, ...giver(running) }
		}),
		...(waiting && { waiting: { ...giver(waiting), months: waiting.months } })
	};
}

export function changeGift(
	sql: SqlStorage,
	change: GiftChange,
	tell: (notice: NewNotice) => void
): void {
	if ('receive' in change) {
		const { id, giverId, months } = change.receive;
		sql.exec(
			'INSERT OR IGNORE INTO gift (id, giver_id, months, at) VALUES (?, ?, ?, ?)',
			id,
			giverId,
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
		tell({ at: change.now, action: 'take-pro', ...giver(ending) });
	} else if ('tell' in change) {
		const [gift] = rows(sql, 'id = ? AND told = 0', change.tell);
		if (!gift) return;
		sql.exec('UPDATE gift SET told = 1 WHERE id = ?', gift.id);
		const { months, until } = gift;
		tell({
			at: change.now,
			action: 'give-pro',
			...giver(gift),
			months,
			...(until !== null && { until }),
			...(change.message && { message: change.message })
		});
	} else if ('order' in change && 'now' in change) {
		sql.exec('DELETE FROM gift_order WHERE at < ?', change.now - 30 * DAY_MS);
		const { id, toId } = change.order;
		sql.exec('INSERT INTO gift_order (id, to_id, at) VALUES (?, ?, ?)', id, toId, change.now);
	} else if ('gave' in change) {
		sql.exec('DELETE FROM gift_order WHERE id = ?', change.order);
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
	} else {
		if ('forget' in change)
			sql.exec("UPDATE gift SET giver_id = '' WHERE giver_id = ?", change.forget);
		else sql.exec("UPDATE gift SET giver_id = '' WHERE until <= ?", change.over);
		// Nor does a notice nobody has closed yet still say who, once no plan is shared with them.
		sql.exec(
			`UPDATE notice SET body = json_remove(json_set(body, '$.from', ''), '$.message')
			 WHERE json_extract(body, '$.from') IS NOT NULL
			   AND json_extract(body, '$.from') NOT IN
			   (SELECT giver_id FROM gift UNION SELECT payer_id FROM shared_plan)`
		);
	}
}

/** The orders not paid for yet, each by our own id for it. */
export const giftOrders = (sql: SqlStorage): string[] =>
	sql
		.exec<{ id: string }>('SELECT id FROM gift_order')
		.toArray()
		.map(({ id }) => id);

/** The account a gift is for, by its payment once that is kept, or else by its order. */
export function giftTo(sql: SqlStorage, id: string, order: string): string | undefined {
	return sql
		.exec<{ to_id: string }>(
			`SELECT to_id FROM gift_given WHERE id = ?
			 UNION ALL SELECT to_id FROM gift_order WHERE id = ?`,
			id,
			order
		)
		.toArray()[0]?.to_id;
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

export const giftUntil = (sql: SqlStorage, id: string): number | undefined =>
	rows(sql, 'id = ?', id)[0]?.until ?? undefined;

/** What it was given, for "Download my data". */
export const giftsReceived = (
	sql: SqlStorage
): (Omit<GiftRow, 'id' | 'giver_id'> & { from: string; support?: true })[] =>
	rows(sql, 'TRUE ORDER BY at').map((gift) => ({
		...giver(gift),
		months: gift.months,
		at: gift.at,
		until: gift.until
	}));
