/**
 * Accounts for admins (plan S27, Trevor 2026-10-30: "accounts should allow seeing all accounts
 * as a base, and clicking into an account opens a modal for the details"): every account, what
 * one was reported for and what admins did about it, and signing it out everywhere. What an admin
 * does about its person goes with a reason (core/protocol/admin/act-protocol.ts). Every route answers
 * 404 unless an admin account asks.
 *
 *   POST /api/admin/accounts/list          -> { accounts: AdminAccount[] }
 *   POST /api/admin/accounts/<id>/sign-out -> { account: AdminAccount | null }
 *   POST /api/admin/accounts/<id>/record   -> AccountRecord
 *
 * No email ever travels in the URL, since Worker logs keep query strings.
 */
import type { GivenPlan } from '#lib/core/payments/given-plan.ts';
import type { StoredLogLine } from '#lib/core/protocol/admin/act-protocol.ts';
import type { ReportStatus } from '#lib/core/protocol/reports/reports-protocol.ts';
import { isLegacyAccountId, isWordAccountId } from '#lib/core/protocol/account/account-id.ts';
import type { TeamRole } from '#lib/core/protocol/admin/team-protocol.ts';
import type { Closing } from '#lib/core/protocol/account/closing.ts';
import type { Suspension } from '#lib/core/protocol/account/notices.ts';

export const ADMIN_ACCOUNTS_API = '/api/admin/accounts';
export const ADMIN_ACCOUNTS_LIST = `${ADMIN_ACCOUNTS_API}/list`;

/** A closing as admins read it: `by` is the admin's username, null when there is none now. */
export type NamedClosing = Omit<Closing, 'by'> & { by: string | null };

/** What an admin sees of one account. */
export interface AdminAccount {
	id: string;
	email: string;
	username: string | null;
	hasPassword: boolean;
	/** Its Profile holds a picture, pronouns, a tag-line or details. */
	hasProfile: boolean;
	/** The name it shows on the Credits page, so a reported one leads here. */
	creditsName?: string;
	createdAt: number;
	/** Devices signed in now. */
	devices: number;
	/** When any of them was last used; undefined with none signed in. */
	lastSeenAt?: number;
	/** Its role on the team (admin/team-protocol.ts); absent off it. */
	role?: TeamRole;
	/** Has Pro now, paid for or given. */
	pro: boolean;
	/** The Pro an admin gave it, while it lasts. */
	given?: GivenPlan;
	suspended?: Suspension;
	/** An admin deleted it, and until it is erased any of them can keep it. */
	closing?: NamedClosing;
}

/** A report about an account, as its page lists it. */
export interface AccountReport {
	id: number;
	title: string;
	status: ReportStatus;
	createdAt: number;
}

/** What an account was reported for, and what admins did about it; each newest first. */
export interface AccountRecord {
	reports: AccountReport[];
	acts: (StoredLogLine & { id: number })[];
}

export interface AdminAccountList {
	accounts: AdminAccount[];
}

export interface AdminAccountResponse {
	account: AdminAccount | null;
}

export type AdminAccountAction = 'sign-out' | 'record';

/** The path of an action on one account. */
export function adminAccountPath(id: string, action: AdminAccountAction): string {
	return `${ADMIN_ACCOUNTS_API}/${id}/${action}`;
}

/** The account id and action in a path, or undefined for any other path. */
export function parseAdminAccountPath(
	pathname: string
): { id: string; action: AdminAccountAction } | undefined {
	const match = /^\/api\/admin\/accounts\/([a-z0-9-]{1,80})\/(sign-out|record)$/.exec(pathname);
	if (!match || !(isWordAccountId(match[1]) || isLegacyAccountId(match[1]))) return undefined;
	return { id: match[1], action: match[2] as AdminAccountAction };
}

/** The list's order: by email, so an account keeps its place as it is used. */
export function sortAdminAccounts(accounts: readonly AdminAccount[]): AdminAccount[] {
	return [...accounts].sort((a, b) => a.email.localeCompare(b.email) || a.id.localeCompare(b.id));
}

/** The columns of the admins' table of accounts (Trevor, 2026-11-12: a table like Live games). */
export type AdminAccountColumn =
	'email' | 'username' | 'role' | 'plan' | 'devices' | 'lastUsed' | 'since';

/** Higher holds more rights; none is 0. */
const ROLE_RANK: Record<TeamRole, number> = { moderator: 1, admin: 2, owner: 3 };

/** What a column sorts by: text in reading order, numbers and times by size. */
function sortValue(account: AdminAccount, column: AdminAccountColumn): string | number {
	switch (column) {
		case 'email':
			return account.email;
		case 'username':
			return account.username ?? '';
		case 'role':
			return account.role ? ROLE_RANK[account.role] : 0;
		case 'plan':
			return account.pro ? 1 : 0;
		case 'devices':
			return account.devices;
		case 'lastUsed':
			return account.lastSeenAt ?? 0;
		case 'since':
			return account.createdAt;
	}
}

/**
 * The accounts in a column's order, ties by email (sortAdminAccounts), so the list never
 * shuffles between loads.
 */
export function orderAdminAccounts(
	accounts: readonly AdminAccount[],
	column: AdminAccountColumn,
	direction: 'ascending' | 'descending'
): AdminAccount[] {
	const sign = direction === 'ascending' ? 1 : -1;
	return sortAdminAccounts(accounts).sort((a, b) => {
		const x = sortValue(a, column);
		const y = sortValue(b, column);
		return sign * (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string));
	});
}

/** A column's first direction: the newest, busiest, team and Pro first; text from A. */
export function firstAdminAccountDirection(column: AdminAccountColumn): 'ascending' | 'descending' {
	return column === 'email' || column === 'username' ? 'ascending' : 'descending';
}
