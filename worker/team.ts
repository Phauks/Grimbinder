/**
 * The Team page's routes (core/protocol/admin/team-protocol.ts): who runs the site, giving and
 * ending roles, and clearing a second step someone lost.
 */
import { normaliseEmail, usernameKey } from '../src/lib/core/protocol/account/account-protocol.ts';
import type { TeamAction } from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	parseTeamChange,
	TEAM_API,
	TEAM_CHANGE_API,
	type Team,
	type TeamChange,
	mayChoose,
	type GivenRole,
	type TeamMember,
	type TeamRole
} from '../src/lib/core/protocol/admin/team-protocol.ts';
import { roleEmail, stepResetEmail } from './account/email.ts';
import { directoryStub, emailStub, nameStub, userStub } from './account/objects.ts';
import { getUser, type Env } from './account/routes.ts';
import { askForCode, type AdminSession } from './admin-code.ts';
import { emailAdmins } from './admin-emails.ts';
import { isAdmin, teamList, teamRole } from './admins.ts';
import { noStore, text } from './http.ts';
import { endWatching } from './live-games.ts';
import { reportBox } from './report-box.ts';
import type { RoomEnv } from './room-env.ts';
import { logSecurity } from './security-log.ts';
import { readCappedJson } from '../src/lib/core/sync/request-body.ts';

const MAX_BODY = 1000;
const RANK: Record<TeamRole, number> = { owner: 0, admin: 1, moderator: 2 };

/** Everyone on the team as they are now, owners first. */
async function readTeam(env: Env, mine: TeamRole): Promise<Team> {
	const team = await teamList(env);
	if (!team) return { members: [], owned: false, mine };
	const person = async (
		role: TeamMember['role'],
		id: string | undefined,
		email?: string
	): Promise<TeamMember | undefined> => {
		const user = id === undefined ? undefined : userStub(env, id);
		const profile = await user?.profile();
		if (!user || !profile) {
			return email === undefined
				? undefined
				: { email, username: null, role, secondStep: false, devices: 0 };
		}
		const [secondStep, sessions] = await Promise.all([user.hasSecondStep(), user.sessions('')]);
		return {
			id,
			email: profile.email,
			username: profile.username,
			role,
			secondStep,
			devices: sessions.length,
			...(sessions.length && { lastSeenAt: Math.max(...sessions.map((s) => s.lastSeenAt)) })
		};
	};
	const owners = new Set(team.owners.map(({ id }) => id));
	const found = await Promise.all([
		...team.owners.map(({ id, email }) => person('owner', id, email)),
		...team.named.map(({ id, email }) => person('admin', id, email)),
		...team.listed
			.filter(({ id }) => !owners.has(id))
			.map(async ({ id, role, by, at }) => {
				const member = await person(role, id);
				if (!member || by === undefined) return member;
				const giver = by === null ? undefined : await userStub(env, by).profile();
				return { ...member, at, by: giver?.username ?? null };
			})
	]);
	const members = found
		.filter((member) => member !== undefined)
		.sort(
			(a, b) =>
				RANK[a.role] - RANK[b.role] || (a.username ?? a.email).localeCompare(b.username ?? b.email)
		);
	return { members, owned: team.owners.length > 0, mine };
}

/** The account with that username or email. */
async function accountNamed(env: Env, who: string): Promise<string | undefined> {
	return normaliseEmail(who)
		? emailStub(env, who).ownerId()
		: nameStub(env, usernameKey(who.replace(/^@/, ''))).holder();
}

/** Why it can't be done, or what does it once a code was typed. */
async function plan(
	env: Env & RoomEnv,
	url: URL,
	auth: AdminSession,
	mine: TeamRole,
	asked: TeamChange,
	now: number
): Promise<string | (() => Promise<void>)> {
	const directory = directoryStub(env);
	const id = asked.action === 'add' ? await accountNamed(env, asked.who) : asked.account;
	const user = id === undefined ? undefined : userStub(env, id);
	const standing = await user?.standing();
	if (!directory || !id || !user || !standing || standing.state === 'gone')
		return 'No account has that username or email.';
	const role = await teamRole(env, url, standing.user);
	const who = { id, username: standing.user.username };
	const by = auth.user.username;
	const log = (action: TeamAction) =>
		reportBox(env).addLog({ at: now, admin: auth.userId, account: id, action });

	const give =
		(next: GivenRole, admins: string[] = []) =>
		async () => {
			// Its yes to the rules, if any, goes with the role it was for.
			await directory.giveRole(id, { role: next, by: auth.userId, at: now });
			if (next === 'moderator') await user.endAdminKeys();
			await log(`role-${next}`);
			await emailAdmins(env, url, (to) => roleEmail(to, who, next, by), admins);
		};
	const notYours = (one: TeamRole) => !mayChoose(mine, one) && 'Only an owner can do this.';

	if (asked.action === 'add') {
		const refused = notYours(asked.role);
		if (refused) return refused;
		if (role) return 'They’re already on the team.';
		if (standing.state === 'closed') return 'That account is closed.';
		if (standing.user.suspended) return 'That account is suspended.';
		return give(asked.role, [standing.user.email]);
	}
	if (!role) return 'They aren’t on the team any more.';
	if (role === 'owner' && asked.action !== 'reset-step') return 'Owners are chosen in Cloudflare.';
	// An owner's second step is another owner's to reset.
	if (role === 'owner' ? mine !== 'owner' : notYours(role)) return 'Only an owner can do this.';
	if (asked.action === 'role') {
		if (asked.role === role) return 'That’s their role already.';
		return notYours(asked.role) || give(asked.role, [standing.user.email]);
	}
	if (asked.action === 'remove') {
		const ended = role === 'admin' ? 'admin' : 'moderator';
		return async () => {
			await directory.endRole(id);
			await user.endAdminKeys();
			await endWatching(env, id);
			await log('role-ended');
			await emailAdmins(env, url, (to) => roleEmail(to, who, ended, by, true), [
				standing.user.email
			]);
		};
	}
	if (id === auth.userId) return 'Change your own in Account.';
	return async () => {
		await user.clearSecondStep();
		await endWatching(env, id);
		await log('step-reset');
		await emailAdmins(env, url, (to) => stepResetEmail(to, who, by));
	};
}

/** Answers 404 unless an admin's session asks, as the other admin routes; undefined for other paths. */
export async function handleTeam(
	request: Request,
	env: Env & RoomEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== TEAM_API && !url.pathname.startsWith(`${TEAM_API}/`)) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (
		request.headers.get('Origin') !== url.origin ||
		!(request.headers.get('Content-Type') ?? '').startsWith('application/json')
	) {
		return text('This request must come from the app', 403);
	}
	const mine = await teamRole(env, url, auth.user);
	if (!mine) return text('Not found', 404);
	if (url.pathname === TEAM_CHANGE_API) {
		const body = await readCappedJson(request, MAX_BODY);
		const asked = parseTeamChange(body);
		if (!asked) return text('Bad request', 400);
		const now = Date.now();
		const planned = await plan(env, url, auth, mine, asked, now);
		if (typeof planned === 'string') return text(planned, 409);
		const wait = await askForCode(env, auth, (body as { code?: unknown }).code, now, 'once');
		if (wait) return wait;
		await planned();
		logSecurity('team-changed', { account: auth.userId, action: asked.action });
	} else if (url.pathname !== TEAM_API) return text('Not found', 404);
	return Response.json((await readTeam(env, mine)) satisfies Team, { headers: noStore });
}
