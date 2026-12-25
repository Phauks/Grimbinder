/**
 * What waits for an admin, and how the server stands: the counts on the menu's admin rows, the
 * call data used this month and whether the nightly copy worked (the Dec 22 admin review, picked
 * by Trevor). Answers 404 unless an admin asks, as the admins' other routes.
 *
 *   POST /api/admin/status -> AdminStatus
 */
import type { ServerCopy } from '#lib/core/protocol/account/admin-copies-protocol.ts';

export const ADMIN_STATUS_API = '/api/admin/status';

/** A copy is made every night, so none for this long means one failed: a day, and time to run. */
export const COPY_LATE_MS = 27 * 60 * 60 * 1000;

export type CopyHealth =
	/** The newest copy is recent and holds every account. */
	| 'ok'
	/** The newest copy is recent but some accounts could not be read. */
	| 'part'
	/** No copy since `COPY_LATE_MS`: the last night's broke off or never ran. */
	| 'late';

export interface CopyStatus {
	health: CopyHealth;
	/** The newest copy, if there is one. */
	newest?: Pick<ServerCopy, 'at' | 'accounts' | 'failed'>;
	/** When the newest copy that holds every account was made. */
	lastFull?: number;
}

/** How the copies stand, from the newest one and the newest one that holds every account. */
export function copyStatus(
	newest: ServerCopy | undefined,
	full: ServerCopy | undefined,
	now: number
): CopyStatus {
	const late = !newest || now - newest.at > COPY_LATE_MS;
	return {
		health: late ? 'late' : newest.failed > 0 ? 'part' : 'ok',
		...(newest && {
			newest: { at: newest.at, accounts: newest.accounts, failed: newest.failed }
		}),
		...(full && { lastFull: full.at })
	};
}

/** The account's call data this month against the limits that keep it free. */
export interface CallUsage {
	/** Undefined when Cloudflare's figures could not be read. */
	usedGb?: number;
	audioOnlyGb: number;
	stopGb: number;
}

export interface AdminStatus {
	/** Reports only the admins read (`PRIVATE_REPORT_KINDS`) that are not closed. */
	safetyReports: number;
	/** Posts and replies in the forum that reports hid, until an admin has looked at them. */
	hiddenPosts: number;
	calls: CallUsage;
	/** Undefined where this site has no copies (a local run). */
	copies?: CopyStatus;
}

/** How many things on the Server page need an admin: the count on its menu row. */
export function serverProblems(status: AdminStatus | undefined): number {
	return status?.copies && status.copies.health !== 'ok' ? 1 : 0;
}
