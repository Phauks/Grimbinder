/**
 * Who is an admin: an owner, named in the OWNER_EMAILS setting, or an account an owner made one
 * (account/objects/team.ts; Trevor, 2026-12-27). An admin's API key reaches a short list of its
 * own (admin-keys.ts, Trevor, 2026-12-24) and is never an admin here. Kept apart
 * from reports.ts so the account routes can ask too (Trevor, 2026-10-18: Account settings
 * shows the plan, and Admin) without importing it.
 */
import type { TeamRole } from '../src/lib/core/protocol/admin/team-protocol.ts';
import { emailSender, type EmailEnv } from './account/email.ts';
import { directoryStub, userStub, type AccountEnv } from './account/objects.ts';
import type { TeamSettings } from './account/objects/team.ts';
import type { Authenticated } from './account/objects/user.ts';
import type {
	AccountUser,
	SessionInfo
} from '../src/lib/core/protocol/account/account-protocol.ts';
import { MODERATOR_RULES_AT } from '../src/lib/core/protocol/admin/moderator-protocol.ts';

export interface AdminsEnv extends EmailEnv, AccountEnv, TeamSettings {
	/**
	 * "on" only in the local e2e server: trusts sign-ins whose code is shown on screen. Admin
	 * accounts otherwise count only where sign-in codes really go by email, since a local run
	 * shows the code to whoever asks for it (account/email.ts).
	 */
	ADMINS_TRUST_PREVIEW_SIGN_IN?: string;
}

/** Whether a signed-in account can be trusted to be who it says, for admin rights here. */
export function adminSignInTrusted(env: AdminsEnv, url: URL): boolean {
	return emailSender(env, url).delivery === 'email' || env.ADMINS_TRUST_PREVIEW_SIGN_IN === 'on';
}

/** The settings of this Worker, which only the local server's has: see `AccountDirectory`. */
const settings = ({ OWNER_EMAILS, ADMIN_EMAILS }: TeamSettings): TeamSettings => ({
	OWNER_EMAILS,
	ADMIN_EMAILS
});

/**
 * The role of an account on this site (none where sign-in can't be trusted), whoever is asking:
 * `isAdmin` says what a session may do.
 */
export async function teamRole(
	env: AdminsEnv,
	url: URL,
	{ id, email }: { id: string; email: string }
): Promise<TeamRole | undefined> {
	if (!adminSignInTrusted(env, url)) return undefined;
	return directoryStub(env)?.roleOf(id, email, settings(env));
}

/** Whether an account with this email would be an owner's. */
export const namesOwner = async (env: AdminsEnv, email: string): Promise<boolean> =>
	(await directoryStub(env)?.namesOwner(email, settings(env))) ?? false;

const isAdminRole = (role: TeamRole | undefined): boolean => role === 'owner' || role === 'admin';

/** Whether the account is an admin's, or an owner's; a moderator's is not. */
export async function isAdminAccount(
	env: AdminsEnv,
	url: URL,
	account: { id: string; email: string }
): Promise<boolean> {
	return isAdminRole(await teamRole(env, url, account));
}

/** Everyone with a role, and the addresses the settings name. */
export const teamList = async (env: AccountEnv & TeamSettings) =>
	directoryStub(env)?.team(settings(env));

/** Where to write to every owner and admin. */
export async function teamEmails(env: AccountEnv & TeamSettings): Promise<string[]> {
	const team = await teamList(env);
	if (!team) return [];
	const admins = team.listed.filter(({ role }) => role === 'admin');
	const listed = await Promise.all(admins.map(({ id }) => userStub(env, id).profile()));
	const all = [...team.owners, ...team.named, ...listed.flatMap((user) => user ?? [])];
	return [...new Set(all.map(({ email }) => email))];
}

/**
 * Whether this session has admin rights: an admin's account that passed its second step
 * (account/objects/second-step.ts; Trevor, 2026-12-22). Every admin route asks this one
 * function, which no API key passes. The local server lets an admin in who hasn't set the step up.
 * One chosen in the app first says they are 18 or over and agrees to the rules, as moderators do.
 */
export async function isAdmin(env: AdminsEnv, url: URL, auth: Authenticated): Promise<boolean> {
	if (!passedStep(env, auth)) return false;
	const role = await teamRole(env, url, auth.user);
	return isAdminRole(role) && !(await mustAgree(env, role, auth.user));
}

const passedStep = (env: AdminsEnv, { secondStep }: Authenticated): boolean =>
	secondStep === 'passed' || (secondStep === 'none' && env.ADMINS_TRUST_PREVIEW_SIGN_IN === 'on');

/** What a session may do for its account's role, and has yet to do first. */
export async function roleRights(
	env: AdminsEnv,
	url: URL,
	auth: Authenticated
): Promise<Pick<SessionInfo, 'admin' | 'moderator' | 'agrees' | 'secondStep'>> {
	const role = await teamRole(env, url, auth.user);
	if (!role) return { admin: false };
	const passed = passedStep(env, auth);
	const agrees = passed && (await mustAgree(env, role, auth.user));
	return {
		admin: passed && isAdminRole(role) && !agrees,
		...(role === 'moderator' && {
			moderator: agrees ? ('agree' as const) : passed ? ('ready' as const) : ('step' as const)
		}),
		...(agrees && isAdminRole(role) && { agrees }),
		secondStep: ({ none: 'set-up', asked: 'enter', passed: 'done' } as const)[auth.secondStep]
	};
}

/**
 * Whether they have yet to say they are 18 or over and yes to today's rules, before they read what
 * people reported. Not asked of those Cloudflare's settings named, who are the site's own.
 */
async function mustAgree(
	env: AdminsEnv,
	role: TeamRole | undefined,
	{ id, adult, suspended }: AccountUser
): Promise<boolean> {
	if (!role || role === 'owner') return false;
	const entry = await directoryStub(env)?.listedRole(id);
	if (role === 'admin' && entry?.by === undefined) return false;
	return !adult || !!suspended || entry?.agreed?.rules !== MODERATOR_RULES_AT;
}
