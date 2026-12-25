/** `/api/workshop/achievements` (src/lib/core/workshop/workshop-achievements.ts). */
import {
	ACHIEVEMENT_COUNT_API,
	ACHIEVEMENT_STATS_API,
	type AchievementStats,
	type Counted,
	readCountRequest,
	readStatsRequest
} from '../src/lib/core/workshop/workshop-achievements.ts';
import { getUser, isKeyRequest, readBody } from './account/routes.ts';
import { fail, json } from './friends/routes.ts';
import { allowed } from './rate-limits.ts';
import type { WorkshopApi } from './workshop-api.ts';
import type { WorkshopRoutesEnv } from './workshop-routes.ts';

/** Answers a path about how many people have achievements; undefined for any other. */
export async function handleAchievements(
	request: Request,
	env: WorkshopRoutesEnv,
	path: string,
	store: WorkshopApi
): Promise<Response | undefined> {
	if (path !== ACHIEVEMENT_STATS_API && path !== ACHIEVEMENT_COUNT_API) return undefined;
	if (isKeyRequest(request)) return fail(403, 'This key can’t do that.');
	if (request.method !== 'POST') return fail(405, 'Method not allowed');
	const account = (await getUser(request, env))?.userId;
	const counting = path === ACHIEVEMENT_COUNT_API;
	if (counting && !account) return fail(401, 'Sign in first.');
	const caller = account ?? request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (!(await allowed(env, env.SHARE_LOOKUPS, caller))) {
		return fail(429, 'Too many attempts. Wait a minute, then try again.');
	}
	const body = await readBody(request);
	if (counting && account) {
		const change = readCountRequest(body);
		if (!change) return fail(400, 'Bad request.');
		return json((await store.countAchievements(account, change, Date.now())) satisfies Counted);
	}
	const items = readStatsRequest(body);
	if (!items) return fail(400, 'Bad request.');
	return json(
		(await store.achievementStats(items, account, Date.now())) satisfies AchievementStats
	);
}
