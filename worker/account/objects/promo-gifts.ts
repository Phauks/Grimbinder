/**
 * What codes an admin handed out gave an account (src/lib/core/promo/), in its own storage:
 * Pro, extra space for files and words by its name. Each is kept by the id of the use that gave it, and stays once it is
 * over, so giving it again changes nothing.
 */
import type { GivenPlan } from '../../../src/lib/core/payments/given-plan.ts';
import {
	lengthEnds,
	type RewardLength,
	type WaitingPromo
} from '../../../src/lib/core/promo/rewards.ts';
import type { NewNotice } from '../../../src/lib/core/protocol/account/notices.ts';
import { giftsReceived } from './gifts.ts';
import { readSubscriptions, readTrialYes } from './subscriptions.ts';

export const PROMO_GIFT_TABLES = `
	CREATE TABLE IF NOT EXISTS promo_pro (
		id TEXT PRIMARY KEY,
		-- The code's name, which only admins see.
		reason TEXT NOT NULL,
		-- A RewardLength as JSON.
		length TEXT NOT NULL,
		-- 1 when it waits for the day Pro opens to everyone.
		opens INTEGER NOT NULL,
		at INTEGER NOT NULL,
		-- NULL while it waits, for that day or for the account's other Pro to end.
		started_at INTEGER,
		-- NULL for good, once it has started.
		until INTEGER
	);
	CREATE TABLE IF NOT EXISTS promo_space (
		id TEXT PRIMARY KEY,
		bytes INTEGER NOT NULL,
		at INTEGER NOT NULL,
		until INTEGER
	);
	CREATE TABLE IF NOT EXISTS promo_mark (
		id TEXT PRIMARY KEY,
		word TEXT NOT NULL,
		at INTEGER NOT NULL,
		until INTEGER
	)
`;

const GB = 1_000_000_000;

export type PromoGift =
	| { id: string; at: number; pro: { reason: string; length: RewardLength; opens: boolean } }
	| { id: string; at: number; space: { gb: number; length: RewardLength } }
	| { id: string; at: number; mark: { word: string; length: RewardLength } }
	/**
	 * Starts the Pro that has waited longest; `open` once Pro is open to everyone. Asked only of an
	 * account with no other Pro.
	 */
	| { start: { open: boolean }; now: number }
	/** An admin took its Pro back. */
	| { takeBack: number };

type ProRow = {
	id: string;
	reason: string;
	length: string;
	opens: number;
	at: number;
	started_at: number | null;
	until: number | null;
};
const proRows = (sql: SqlStorage, where: string, ...values: SqlStorageValue[]) =>
	sql.exec<ProRow>(`SELECT * FROM promo_pro WHERE ${where}`, ...values).toArray();
const RUNS = 'started_at IS NOT NULL AND (until IS NULL OR until > ?)';

/** The Pro from a code that runs now, the longest, and what waits. */
export function promoProOf(
	sql: SqlStorage,
	now: number
): { running?: GivenPlan; waiting?: WaitingPromo } {
	const [running] = proRows(sql, `${RUNS} ORDER BY until IS NULL DESC, until DESC`, now);
	// One that needn't wait for Pro to open comes first, as it is the next to start.
	const [waiting] = proRows(sql, 'started_at IS NULL ORDER BY opens, at, rowid');
	return {
		...(running && {
			running: { until: running.until, reason: running.reason, at: running.at, fromCode: true }
		}),
		...(waiting && {
			waiting: {
				length: JSON.parse(waiting.length) as RewardLength,
				opens: waiting.opens === 1
			}
		})
	};
}

/** When the Pro a use of a code gave ends; undefined while it waits. */
function promoProEnds(sql: SqlStorage, id: string): number | null | undefined {
	const [row] = proRows(sql, 'id = ?', id);
	return row && row.started_at !== null ? row.until : undefined;
}

/** Whether the account ever had Pro, as far as what is kept with it says. */
function hadPro(sql: SqlStorage, user: { given?: unknown } | undefined): boolean {
	if (!user || user.given) return !!user;
	return (
		readSubscriptions(sql).length > 0 ||
		readTrialYes(sql) !== undefined ||
		giftsReceived(sql).some(({ until }) => until !== null) ||
		proRows(sql, 'started_at IS NOT NULL').length > 0
	);
}

/** The space for files that codes added, in bytes. */
const promoSpace = (sql: SqlStorage, now: number): number =>
	sql
		.exec<{ bytes: number }>(
			`SELECT COALESCE(SUM(bytes), 0) AS bytes FROM promo_space WHERE until IS NULL OR until > ?`,
			now
		)
		.one().bytes;

/** The words codes let it show by its name now, the newest first. */
export const promoMarks = (sql: SqlStorage, now: number): string[] =>
	sql
		.exec<{ word: string }>(
			`SELECT word FROM promo_mark WHERE until IS NULL OR until > ?
			 GROUP BY word ORDER BY MAX(at) DESC, word`,
			now
		)
		.toArray()
		.map(({ word }) => word);

/** An admin cleared its profile: the words end, and using the code again gives none back. */
export const endMarks = (sql: SqlStorage, now: number): void => {
	sql.exec('UPDATE promo_mark SET until = ? WHERE until IS NULL OR until > ?', now, now);
};

/** What codes count for now. */
export interface PromoState {
	/** The space for files they added, in bytes. */
	space: number;
	hadPro: boolean;
	/** When the Pro of the use asked about ends; undefined while it waits. */
	proEnds?: number | null;
}
export const promoStateOf = (
	sql: SqlStorage,
	user: { given?: unknown } | undefined,
	use?: string
): PromoState => ({
	space: promoSpace(sql, Date.now()),
	hadPro: hadPro(sql, user),
	proEnds: use === undefined ? undefined : promoProEnds(sql, use)
});

/** How long after someone used a code its Pro may start without them being told. */
const SOON_MS = 60 * 1000;

/** True when Pro started. */
export function givePromo(
	sql: SqlStorage,
	gift: PromoGift,
	tell: (notice: NewNotice) => void
): boolean {
	if ('pro' in gift) {
		const { reason, length, opens } = gift.pro;
		sql.exec(
			'INSERT OR IGNORE INTO promo_pro (id, reason, length, opens, at) VALUES (?, ?, ?, ?, ?)',
			gift.id,
			reason,
			JSON.stringify(length),
			opens ? 1 : 0,
			gift.at
		);
	} else if ('space' in gift) {
		sql.exec(
			'INSERT OR IGNORE INTO promo_space (id, bytes, at, until) VALUES (?, ?, ?, ?)',
			gift.id,
			gift.space.gb * GB,
			gift.at,
			lengthEnds(gift.space.length, gift.at)
		);
	} else if ('mark' in gift) {
		sql.exec(
			'INSERT OR IGNORE INTO promo_mark (id, word, at, until) VALUES (?, ?, ?, ?)',
			gift.id,
			gift.mark.word,
			gift.at,
			lengthEnds(gift.mark.length, gift.at)
		);
	} else if ('start' in gift) {
		const { now } = gift;
		if (proRows(sql, RUNS, now).length) return true;
		const waiting = proRows(
			sql,
			'started_at IS NULL AND opens <= ? ORDER BY opens, at, rowid',
			gift.start.open ? 1 : 0
		);
		for (const { id, at, length } of waiting) {
			const until = lengthEnds(JSON.parse(length) as RewardLength, now);
			sql.exec('UPDATE promo_pro SET started_at = ?, until = ? WHERE id = ?', now, until, id);
			// One given until a day that passed while it waited is over already.
			if (until !== null && until <= now) continue;
			if (now - at > SOON_MS) tell({ at: now, action: 'give-pro', fromCode: true, until });
			return true;
		}
	} else {
		sql.exec(
			`UPDATE promo_pro SET started_at = COALESCE(started_at, ?), until = ?
			 WHERE started_at IS NULL OR until IS NULL OR until > ?`,
			gift.takeBack,
			gift.takeBack,
			gift.takeBack
		);
	}
	return false;
}

/** What codes gave it, for "Download my data", without the name admins gave a code. */
export const promoGiftsKept = (sql: SqlStorage) => ({
	pro: proRows(sql, 'TRUE ORDER BY at').map(({ length, at, started_at, until }) => ({
		length: JSON.parse(length) as RewardLength,
		at,
		startedAt: started_at,
		until
	})),
	space: sql
		.exec<{ bytes: number; at: number; until: number | null }>(
			'SELECT bytes, at, until FROM promo_space ORDER BY at'
		)
		.toArray(),
	marks: sql
		.exec<{ word: string; at: number; until: number | null }>(
			'SELECT word, at, until FROM promo_mark ORDER BY at'
		)
		.toArray()
});
