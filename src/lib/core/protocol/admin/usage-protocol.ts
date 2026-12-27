/**
 * What each account used in a month, for the admins' Usage tab on Accounts (plan M217; Trevor,
 * 2026-12-27: "analyze costs and usage per user"). Only numbers: never a day, a room or who was
 * there, and they are deleted after six months or with the account (worker/usage/book.ts).
 * Every route answers 404 unless an admin account asks, and no API key reaches them.
 *
 *   POST /api/admin/usage         { month? }   -> UsageList
 *   POST /api/admin/usage/person  { account }  -> PersonUsage, and a line in the admin log
 */
export const ADMIN_USAGE_API = '/api/admin/usage';
export const ADMIN_PERSON_USAGE_API = `${ADMIN_USAGE_API}/person`;

/** Counted up during the month. */
export const COUNTED = ['rooms', 'calls', 'helper', 'emails', 'refused', 'limited'] as const;
/** Bytes kept, as they were when last looked at in the month. */
export const STORED = ['files', 'items', 'recordings'] as const;

export type CountedUse = (typeof COUNTED)[number];
export type StoredUse = (typeof STORED)[number];
export type UsageKind = CountedUse | StoredUse;

/**
 * - `rooms`: opened, and `calls`: the bytes of call data sent in them, to everyone there;
 * - `files`: its own pictures and sounds, `items`: its Workshop items, `recordings`: of calls;
 * - `helper`: answers from the Helper, `emails`: sent to it;
 * - `refused`: failed sign-ins, `limited`: requests a rate limit stopped.
 * One that is missing is none.
 */
export type UsageNumbers = Partial<Record<UsageKind, number>>;

/** Stands for the hosts who had no account, together. */
export const NO_ACCOUNT = '';

export interface UsageRow {
	/** Its id, or `NO_ACCOUNT`. */
	account: string;
	numbers: UsageNumbers;
}

export interface UsageList {
	/** `2026-12`, in UTC. */
	month: string;
	/** The months there are numbers for, and this one, newest first. */
	months: string[];
	rows: UsageRow[];
	/** The whole app's call data that month, as Cloudflare counts it; missing when not known. */
	callGb?: number;
}

export interface PersonUsage {
	/** The last six months, oldest first, those with nothing too. */
	months: { month: string; numbers: UsageNumbers }[];
	/** The most bytes its plan keeps: files and Workshop items together. */
	room: number;
	/** Reports about it that are there now. */
	reports: { open: number; upheld: number };
}

/** Months kept, this one with them. */
export const USAGE_MONTHS = 6;

/** The month `now` is in, `back` months earlier. */
export function usageMonth(now: number, back = 0): string {
	const at = new Date(now);
	return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - back, 1))
		.toISOString()
		.slice(0, 7);
}

/** Every month kept, oldest first. */
export const usageMonths = (now: number): string[] =>
	Array.from({ length: USAGE_MONTHS }, (_, i) => usageMonth(now, USAGE_MONTHS - 1 - i));
