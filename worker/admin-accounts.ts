import { noStore, text } from './http.ts';
import {
	ADMIN_ACCOUNTS_API,
	ADMIN_ACCOUNTS_LIST,
	parseAdminAccountPath,
	sortAdminAccounts,
	type AccountRecord,
	type AdminAccount,
	type AdminAccountList,
	type AdminAccountResponse
} from '../src/lib/core/protocol/account/admin-accounts-protocol.ts';
import type { Closing } from '../src/lib/core/protocol/account/closing.ts';
import { adminSignedOutEmail } from './account/email.ts';
import { withGiverNames } from './account/gift-names.ts';
import { directoryStub, userStub } from './account/objects.ts';
import { getUser, type Env } from './account/routes.ts';
import { emailAdmins } from './admin-emails.ts';
import { isAdmin, isAdminAccount, teamRole } from './admins.ts';
import { endWatching } from './live-games.ts';
import { reportBox } from './report-box.ts';
import type { RoomEnv } from './room-env.ts';
import { hasPlan } from './payments/providers.ts';

/**
 * Every account in the directory (objects/directory.ts), each as it is now. An id whose
 * account is gone leaves the list, as Live games drops a closed room.
 */
async function listAccounts(env: Env, url: URL): Promise<AdminAccount[]> {
	const directory = directoryStub(env);
	if (!directory) return [];
	const accounts: AdminAccount[] = [];
	await Promise.all(
		(await directory.ids()).map(async (id) => {
			const account = await adminAccount(env, url, id);
			if (account) accounts.push(account);
			else await directory.remove(id);
		})
	);
	return sortAdminAccounts(accounts);
}

async function adminAccount(env: Env, url: URL, id: string): Promise<AdminAccount | null> {
	const user = userStub(env, id);
	const standing = await user.standing();
	if (standing.state === 'gone') return null;
	const profile = await withGiverNames(env, standing.user);
	const [sessions, hasLook, credit, role, pro] = await Promise.all([
		user.sessions(''),
		user.hasLook(),
		directoryStub(env)?.credit(id),
		teamRole(env, url, profile),
		// Closing it ended its plan, which the payment company may not have told us yet.
		standing.state === 'open' && hasPlan(env, url, user)
	]);
	return {
		id,
		email: profile.email,
		username: profile.username,
		hasPassword: profile.hasPassword,
		// Its name on the Credits page goes with "Clear profile" too.
		hasProfile: hasLook || Boolean(credit),
		...(credit ? { creditsName: credit } : {}),
		createdAt: profile.createdAt,
		devices: sessions.length,
		...(sessions.length ? { lastSeenAt: Math.max(...sessions.map((s) => s.lastSeenAt)) } : {}),
		...(role && { role }),
		pro,
		...(profile.suspended && { suspended: profile.suspended }),
		// With a code's name, which is only for admins.
		...(profile.given && {
			given: standing.user.given?.fromCode ? standing.user.given : profile.given
		}),
		...(standing.state === 'closed' && { closing: await namedClosing(env, standing.closing) })
	};
}

/** With the admin's username of today in place of their account. */
async function namedClosing(env: Env, { at, until, by, rule }: Closing) {
	const admin = await userStub(env, by).profile();
	return { at, until, by: admin?.username ?? null, ...(rule && { rule }) };
}

function answer(account: AdminAccount | null): Response {
	return Response.json({ account } satisfies AdminAccountResponse, { headers: noStore });
}

/**
 * `/api/admin/accounts/*` (plan S27; admin-accounts-protocol.ts). Answers 404 unless an
 * admin account asks, so the routes don't advertise themselves (as Live games). Every
 * request must come from our own pages with a JSON body, as the account routes. Undefined
 * for other paths.
 */
export async function handleAdminAccounts(
	request: Request,
	env: Env & RoomEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== ADMIN_ACCOUNTS_API && !url.pathname.startsWith(`${ADMIN_ACCOUNTS_API}/`))
		return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (
		request.headers.get('Origin') !== url.origin ||
		!(request.headers.get('Content-Type') ?? '').startsWith('application/json')
	) {
		return text('This request must come from the app', 403);
	}

	if (url.pathname === ADMIN_ACCOUNTS_LIST && request.method === 'POST') {
		const accounts = await listAccounts(env, url);
		return Response.json({ accounts } satisfies AdminAccountList, { headers: noStore });
	}

	const target = parseAdminAccountPath(url.pathname);
	if (!target) return text('Not found', 404);
	const user = userStub(env, target.id);
	const standing = await user.standing();
	if (standing.state === 'gone') return text('Not found', 404);
	const profile = standing.user;
	if (target.action === 'sign-out' && request.method === 'POST') {
		await user.endAllSessions();
		await reportBox(env).addLog({
			at: Date.now(),
			admin: auth.userId,
			action: 'signed-out',
			account: target.id
		});
		// The quickest way to throw a thief out, and one a thief could use, so the admins hear.
		if (await isAdminAccount(env, url, profile)) {
			await endWatching(env, target.id);
			await emailAdmins(env, url, (to) =>
				adminSignedOutEmail(to, profile.username, auth.user.username)
			);
		}
		return answer(await adminAccount(env, url, target.id));
	}
	if (target.action === 'record' && request.method === 'POST') {
		const box = reportBox(env);
		const [reports, acts] = await Promise.all([box.aboutAccount(target.id), box.log(target.id)]);
		// Opening its usage is in the admin log, but did nothing to it.
		const done = acts.filter(({ action }) => action !== 'usage-seen');
		return Response.json({ reports, acts: done } satisfies AccountRecord, { headers: noStore });
	}
	return text('Method not allowed', 405);
}
