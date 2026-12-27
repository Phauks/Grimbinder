/**
 * Copies of the server's data for admins (the Dec 22 app review, point 8): the shared data
 * Worker copies accounts, the Workshop, reports and game history every night and keeps each
 * copy 30 days (worker/copies/). An admin sees what a copy holds that is missing now and puts
 * back what they tick; nothing else changes. Every route answers 404 unless an admin asks.
 *
 *   POST /api/admin/copies/list          -> { copies: ServerCopy[] }, newest first
 *   POST /api/admin/copies/take          -> { copy: ServerCopy }
 *   POST /api/admin/copies/<id>/compare  -> CopyContents
 *   POST /api/admin/copies/<id>/restore  body: RestoreRequest -> RestoreResult
 *
 * No email ever travels in the URL, since Worker logs keep query strings.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { isLegacyAccountId, isWordAccountId } from './account-id.ts';

export const ADMIN_COPIES_API = '/api/admin/copies';
export const ADMIN_COPIES_LIST = `${ADMIN_COPIES_API}/list`;
export const ADMIN_COPIES_TAKE = `${ADMIN_COPIES_API}/take`;

/** How long a copy is kept, and a deleted Workshop file with it. */
export const COPY_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

/** Why a copy was made: the nightly one, an admin's, or the one taken before a restore. */
export type CopyReason = 'nightly' | 'asked' | 'before-restore';

export interface ServerCopy {
	/** From `copyId`. */
	id: string;
	at: number;
	reason: CopyReason;
	accounts: number;
	items: number;
	reports: number;
	games: number;
	/** Accounts that could not be copied. */
	failed: number;
}

/** How something in a copy stands now: still there, or gone from the server. */
export type CopyState = 'here' | 'gone';

/** What a copy holds, beside how each part stands now. */
export interface CopyContents {
	copy: ServerCopy;
	accounts: {
		id: string;
		email: string;
		username: string | null;
		docs: number;
		state: CopyState;
	}[];
	items: { id: string; name: string; author: string; state: CopyState }[];
	reports: { id: number; title: string; state: CopyState }[];
	/** Games in the history that are gone now. */
	gamesGone: number;
}

/**
 * What to put back. An account that is gone comes back whole; one still here gets back only
 * the documents it no longer has, or with `replace` every document as it was in the copy.
 */
export interface RestoreRequest {
	accounts: string[];
	items: string[];
	reports: number[];
	games: boolean;
	replace: boolean;
}

/** Why something could not be put back. */
export type RestoreProblem =
	/** Another account uses the email now. */
	| 'email-taken'
	/** An admin deleted it days ago, and Accounts still holds it whole. */
	| 'closed'
	/** The Workshop item's author has no account now. */
	| 'no-author'
	/** The copy doesn't hold it, or holds no readable copy of it. */
	| 'not-in-copy';

export interface RestoreResult {
	/** The copy taken just before, to go back to. */
	before: string;
	/** Documents put back, over all the accounts. */
	docs: number;
	accounts: string[];
	items: string[];
	reports: number;
	games: number;
	/** Accounts back without their username, which someone else has now. */
	withoutUsername: string[];
	problems: { id: string; problem: RestoreProblem }[];
}

const COPY_ID = /^\d{8}T\d{9}Z[0-9a-f]{8}$/;

export function isCopyId(value: unknown): value is string {
	return typeof value === 'string' && COPY_ID.test(value);
}

/** When it was made, then a random part, so two copies at once never share their files. */
export function copyId(at: number): string {
	return new Date(at).toISOString().replace(/[-:.]/g, '') + crypto.randomUUID().slice(0, 8);
}

/** When a copy was made, from its id. */
export function copyTime(id: string): number {
	return Date.parse(
		id.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(\d{3})Z.*$/, '$1-$2-$3T$4:$5:$6.$7Z')
	);
}

export type AdminCopyAction = 'compare' | 'restore';

export function adminCopyPath(id: string, action: AdminCopyAction): string {
	return `${ADMIN_COPIES_API}/${id}/${action}`;
}

export function parseAdminCopyPath(
	pathname: string
): { id: string; action: AdminCopyAction } | undefined {
	const match = /^\/api\/admin\/copies\/([0-9TZa-f]+)\/(compare|restore)$/.exec(pathname);
	return match && isCopyId(match[1])
		? { id: match[1], action: match[2] as AdminCopyAction }
		: undefined;
}

/** The most things one restore puts back. */
const MAX_PARTS = 500;

const listOf = <T>(value: unknown, is: (item: unknown) => item is T): T[] | undefined =>
	Array.isArray(value) && value.length <= MAX_PARTS && value.every(is) ? value : undefined;

/** The restore asked for, checked; undefined when any part is missing or wrong, or it asks for nothing. */
export function parseRestoreRequest(body: unknown): RestoreRequest | undefined {
	if (!isObject(body)) return undefined;
	const accounts = listOf(
		body.accounts,
		(id): id is string => typeof id === 'string' && (isWordAccountId(id) || isLegacyAccountId(id))
	);
	const items = listOf(
		body.items,
		(id): id is string => typeof id === 'string' && /^[a-z0-9]{10}$/.test(id)
	);
	const reports = listOf(body.reports, (id): id is number => Number.isSafeInteger(id));
	const { games, replace } = body;
	if (!accounts || !items || !reports) return undefined;
	if (typeof games !== 'boolean' || typeof replace !== 'boolean') return undefined;
	if (!accounts.length && !items.length && !reports.length && !games) return undefined;
	return { accounts, items, reports, games, replace };
}
