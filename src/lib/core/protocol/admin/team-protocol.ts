/**
 * Who runs the site (Trevor, 2026-12-27: "What happens when I have 9 accounts and add a 10th
 * admin?"). Owners are named in the OWNER_EMAILS setting on Cloudflare and nowhere else; they
 * choose the admins here. Every route answers 404 unless an admin's account asks.
 *
 *   POST /api/admin/team         {}          -> Team
 *   POST /api/admin/team/change  TeamChange  -> Team, or what went wrong in words. An owner's
 *                                alone, each with its own `code` of the second step
 */
import { isLegacyAccountId, isWordAccountId } from '#lib/core/protocol/account/account-id.ts';

export const TEAM_API = '/api/admin/team';
export const TEAM_CHANGE_API = `${TEAM_API}/change`;

export type TeamRole = 'owner' | 'admin';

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
	/** Whether the one asking is an owner, so may change it. */
	owner: boolean;
}

/** `who` is a username or an email. */
export type TeamChange = { action: 'add'; who: string } | { action: TeamStep; account: string };
const STEPS = ['remove', 'reset-step'] as const;
type TeamStep = (typeof STEPS)[number];

const MAX_WHO = 254;

/** A change as its action needs it, or undefined. */
export function parseTeamChange(raw: unknown): TeamChange | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { action, who, account } = raw as Record<string, unknown>;
	if (action === 'add') {
		const name = typeof who === 'string' ? who.trim() : '';
		return name && name.length <= MAX_WHO ? { action, who: name } : undefined;
	}
	const step = STEPS.find((each) => each === action);
	if (!step || typeof account !== 'string' || account.length > 80) return undefined;
	if (!isWordAccountId(account) && !isLegacyAccountId(account)) return undefined;
	return { action: step, account };
}
