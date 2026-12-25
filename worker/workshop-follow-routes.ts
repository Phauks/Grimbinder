/** `/api/workshop/follows` (src/lib/core/workshop/workshop-follows.ts), for a signed-in account. */
import {
	type FollowedItems,
	type Following,
	parseFollowPath,
	WORKSHOP_FOLLOWS_API
} from '../src/lib/core/workshop/workshop-follows.ts';
import {
	normaliseUsername,
	usernameKey
} from '../src/lib/core/protocol/account/account-protocol.ts';
import { nameStub, userStub } from './account/objects.ts';
import { readBody } from './account/routes.ts';
import { fail, json } from './friends/routes.ts';
import { allowed } from './rate-limits.ts';
import type { WorkshopApi } from './workshop-api.ts';
import type { Named } from './workshop-people.ts';
import type { WorkshopRoutesEnv } from './workshop-routes.ts';

/** The account with this username, whoever it blocks: its profile is open to anyone too. */
async function findCreator(env: WorkshopRoutesEnv, name: string): Promise<Named | undefined> {
	const username = normaliseUsername(name);
	const account = username && (await nameStub(env, usernameKey(username)).holder());
	const user = account ? await userStub(env, account).profile() : undefined;
	return account && user?.username ? { account, name: user.username } : undefined;
}

/** Answers a path about following; undefined for any other. */
export async function handleFollows(
	request: Request,
	env: WorkshopRoutesEnv,
	path: string,
	store: WorkshopApi,
	account: string
): Promise<Response | undefined> {
	if (path === WORKSHOP_FOLLOWS_API) {
		if (request.method !== 'GET') return fail(405, 'Method not allowed');
		const items = await store.newFromFollowed(account, Date.now());
		return json({ items } satisfies FollowedItems);
	}
	const name = parseFollowPath(path);
	if (name === undefined) return undefined;
	if (!(await allowed(env, env.SHARE_LOOKUPS, account))) {
		return fail(429, 'Too many attempts. Wait a minute, then try again.');
	}
	const creator = await findCreator(env, name);
	if (!creator) return fail(404, 'Nobody has this username.');
	if (request.method === 'GET') {
		const following = await store.follows(account, creator.account);
		return json({ following } satisfies Following);
	}
	const on = (await readBody(request))?.on;
	if (typeof on !== 'boolean' || (on && creator.account === account)) {
		return fail(400, 'Bad request.');
	}
	return (await store.follow(account, creator, on))
		? json({ following: on } satisfies Following)
		: fail(409, 'You can’t follow any more creators. Stop following one first.');
}
