/**
 * What each account used in a month, for the admins' Usage tab on Accounts (plan M217; Trevor,
 * 2026-12-27: "analyze costs and usage per user"). Only numbers: never a day, a room or who was
 * there, and they are deleted after six months or with the account (worker/usage/book.ts).
 * Every route answers 404 unless an admin account asks, and no API key reaches them.
 *
 *   POST /api/admin/usage         { month? }   -> UsageList
 *   POST /api/admin/usage/person  { account }  -> PersonUsage, and a line in the admin log
 *   POST /api/admin/usage/signs   {}           -> SignList
 *   POST /api/admin/usage/clear   ClearSign    -> 204, and a line in the admin log
 */
export const ADMIN_USAGE_API = '/api/admin/usage';
export const ADMIN_PERSON_USAGE_API = `${ADMIN_USAGE_API}/person`;
export const ADMIN_SIGNS_API = `${ADMIN_USAGE_API}/signs`;
export const ADMIN_CLEAR_SIGN_API = `${ADMIN_USAGE_API}/clear`;

/** Counted up during the month. */
export const COUNTED = ['rooms', 'calls', 'helper', 'emails', 'refused', 'limited'] as const;
/** Bytes kept, as they were when last looked at in the month. */
export const STORED = ['files', 'items', 'recordings'] as const;

export type CountedUse = (typeof COUNTED)[number];
export type StoredUse = (typeof STORED)[number];
export type UsageKind = CountedUse | StoredUse;

/** What an admin may want to look at (usage-signs.ts); worked out when one does, never stored. */
export const SIGNS = ['calls', 'limited', 'reported', 'refused', 'taken-down'] as const;
export type Sign = (typeof SIGNS)[number];
/** An admin said a sign looks fine: how much it was then, so that it comes back if it grows. */
export type ClearedSign = `cleared-${Sign}`;

/**
 * - `rooms`: opened, and `calls`: the bytes of call data sent in them, to everyone there;
 * - `files`: its own pictures and sounds, `items`: its Workshop items, `recordings`: of calls;
 * - `helper`: answers from the Helper, `emails`: sent to it;
 * - `refused`: failed sign-ins, `limited`: requests a rate limit stopped.
 * One that is missing is none.
 */
export type UsageNumbers = Partial<Record<UsageKind | ClearedSign, number>>;

/** Stands for the hosts who had no account, together. */
export const NO_ACCOUNT = '';

export interface UsageRow {
	/** Its id, or `NO_ACCOUNT`. */
	account: string;
	numbers: UsageNumbers;
}

/** What was reported about an account in a month, and what admins took down of its. */
export interface MonthRecord {
	/** Reports that wait, and those an admin did something about it for. */
	open: number;
	upheld: number;
	/** The people who sent those; whoever wasn't signed in counts as one. */
	reporters: number;
	takenDown: number;
}

export interface AccountRecord extends MonthRecord {
	account: string;
}

/** One sign that shows now. */
export interface AccountSign {
	sign: Sign;
	/** How much there was: bytes, times, people or items. */
	amount: number;
}

export interface SignRow extends AccountSign {
	account: string;
	/** Its username, if it has one. */
	name?: string;
	month: string;
	/** With `reported`. */
	open?: number;
	upheld?: number;
}
export interface SignList {
	/** This month's, and last month's in the first week of one. */
	signs: SignRow[];
}

export interface ClearSign {
	account: string;
	month: string;
	sign: Sign;
}

export interface UsageList {
	/** `2026-12`, in UTC. */
	month: string;
	/** The months there are numbers for, and this one, newest first. */
	months: string[];
	rows: (UsageRow & { signs?: Sign[] })[];
	/** The whole app's call data that month, as Cloudflare counts it; missing when not known. */
	callGb?: number;
}

export interface PersonUsage {
	/** The last six months, oldest first, those with nothing too. */
	months: PersonMonth[];
	/** The most bytes its plan keeps: files and Workshop items together. */
	room: number;
}

export interface PersonMonth {
	month: string;
	numbers: UsageNumbers;
	record: MonthRecord;
	signs: AccountSign[];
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

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** The months whose signs are listed: last month's stay for a week, so none is missed. */
export const signMonths = (now: number): string[] => [
	...new Set([usageMonth(now), usageMonth(now - WEEK_MS)])
];

/** When a month starts and the next one does. */
export function monthSpan(month: string): [from: number, to: number] {
	const from = Date.parse(`${month}-01T00:00:00Z`);
	const at = new Date(from);
	return [from, Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1)];
}
