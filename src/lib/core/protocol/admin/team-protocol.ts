/**
 * Who runs the site (Trevor, 2026-12-27: "What happens when I have 9 accounts and add a 10th
 * admin?"; "What about a moderator class of accounts as well?"). Owners are named in the
 * OWNER_EMAILS setting on Cloudflare and nowhere else; they choose the admins here, and owners and
 * admins choose the moderators. Every route answers 404 unless an admin's account asks.
 *
 *   POST /api/admin/team         {}          -> Team
 *   POST /api/admin/team/change  TeamChange  -> Team, or what went wrong in words, each with
 *                                its own `code` of the second step
 */
import { isLegacyAccountId, isWordAccountId } from '#lib/core/protocol/account/account-id.ts';

export const TEAM_API = '/api/admin/team';
export const TEAM_CHANGE_API = `${TEAM_API}/change`;

/** What someone can be made here. */
export const GIVEN_ROLES = ['moderator', 'admin'] as const;
export type GivenRole = (typeof GIVEN_ROLES)[number];
export type TeamRole = 'owner' | GivenRole;

/** An owner has every right an admin has; a moderator has not. */
export const isAdminRole = (role: TeamRole | undefined): boolean =>
	role === 'owner' || role === 'admin';

/** Whether one with role `by` may give, change or end `role`: only owners choose admins. */
export const mayChoose = (by: TeamRole | undefined, role: TeamRole): boolean =>
	role !== 'owner' && (by === 'owner' || (by === 'admin' && role === 'moderator'));

export interface TeamMember {
	/** Undefined for an address Cloudflare names that no account has. */
	id?: string;
	email: string;
	username: string | null;
	role: TeamRole;
	/** Set up; without it, the role does nothing yet. */
	secondStep: boolean;
	devices: number;
	lastSeenAt?: number;
	/** Who gave the role and when; neither for one Cloudflare names. `null` once they are gone. */
	by?: string | null;
	at?: number;
}

export interface Team {
	members: TeamMember[];
	/** Whether OWNER_EMAILS names anyone; until then Cloudflare names the admins too. */
	owned: boolean;
	/** The role of the one asking, which says what they may change (`mayChoose`). */
	mine: TeamRole;
}

/** `who` is a username or an email. */
export type TeamChange =
	| { action: 'add'; who: string; role: GivenRole }
	| { action: 'role'; account: string; role: GivenRole }
	| { action: TeamStep; account: string };
const STEPS = ['remove', 'reset-step'] as const;
type TeamStep = (typeof STEPS)[number];

const MAX_WHO = 254;

/** A change as its action needs it, or undefined. */
export function parseTeamChange(raw: unknown): TeamChange | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { action, who, account, role: asked } = raw as Record<string, unknown>;
	const role = GIVEN_ROLES.find((each) => each === asked);
	if (action === 'add') {
		const name = typeof who === 'string' ? who.trim() : '';
		return role && name && name.length <= MAX_WHO ? { action, who: name, role } : undefined;
	}
	const step = STEPS.find((each) => each === action);
	if ((!step && action !== 'role') || typeof account !== 'string' || account.length > 80)
		return undefined;
	if (!isWordAccountId(account) && !isLegacyAccountId(account)) return undefined;
	if (step) return { action: step, account };
	return role && { action: 'role', account, role };
}
