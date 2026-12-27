import {
	ADMIN_GROUPS_API,
	type AdminGroup,
	type AdminGroups
} from '../src/lib/core/protocol/admin/admin-groups-protocol.ts';
import { normaliseGroupCode } from '../src/lib/core/protocol/groups/groups-protocol.ts';
import { getUser, readBody, sameOriginJson, type Env } from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { friendGroup } from './friends/groups.ts';
import { describe, type FriendsEnv } from './friends/routes.ts';
import { noStore, text } from './http.ts';
import { reportBox } from './report-box.ts';

async function adminGroup(env: FriendsEnv, code: string): Promise<AdminGroup | undefined> {
	const group = friendGroup(env, code);
	const [held, licenses] = await Promise.all([group.standing(), group.licenses(Date.now())]);
	if (!held) return undefined;
	const { info } = held;
	const [[owner], holders] = await Promise.all([
		describe(env, [{ id: info.owner, at: 0 }]),
		describe(env, licenses?.holders.map((id) => ({ id, at: 0 })) ?? [])
	]);
	return {
		code,
		name: info.name,
		owner: owner?.username ?? null,
		members: info.members,
		...(licenses && {
			licenses: { ...licenses, holders: holders.map(({ id, username }) => ({ id, username })) }
		})
	};
}

/** Every group with licenses; one that was deleted, or whose licenses ended, leaves the list. */
async function licensedGroups(env: Env & FriendsEnv): Promise<AdminGroup[]> {
	const box = reportBox(env);
	const groups = await Promise.all(
		(await box.licensedGroups()).map(async (code) => {
			const group = await adminGroup(env, code);
			if (group?.licenses) return group;
			await box.groupLicensed(code, false);
			return undefined;
		})
	);
	return groups
		.filter((group) => group !== undefined)
		.sort((a, b) => a.name.localeCompare(b.name) || a.code.localeCompare(b.code));
}

/** `/api/admin/groups` (admin-groups-protocol.ts); undefined for other paths. */
export async function handleAdminGroups(
	request: Request,
	env: Env & FriendsEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== ADMIN_GROUPS_API) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);

	const body = await readBody(request);
	let groups: AdminGroup[] = [];
	if (body?.code === undefined) groups = await licensedGroups(env);
	else {
		const code = normaliseGroupCode(body.code);
		const found = code && (await adminGroup(env, code));
		if (found) groups = [found];
	}
	return Response.json({ groups } satisfies AdminGroups, { headers: noStore });
}
