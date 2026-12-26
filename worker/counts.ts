import { noStore, text } from './http.ts';
import {
	ADMIN_COUNTS_API,
	COUNTS_API,
	countPeriod,
	parseAppCount,
	type AppCounts,
	type CountPeriod
} from '../src/lib/core/protocol/errors/counts-protocol.ts';
import { getUser, readBody, sameOriginJson } from './account/routes.ts';
import type { AccountEnv } from './account/objects.ts';
import { isAdmin, type AdminsEnv } from './admins.ts';
import { gameLedger } from './game-ledger.ts';

export interface CountsEnv extends AccountEnv, AdminsEnv {
	/** Per-address limit on counts, against floods (wrangler.jsonc). */
	COUNTS: RateLimit;
	/** "off" only in the local e2e server, like the other limits. */
	SHARE_LIMITS?: string;
	ENVIRONMENT?: string;
}

/** The counts over the last `days`. */
export async function readCounts(env: CountsEnv, days: CountPeriod): Promise<AppCounts> {
	const counts = await gameLedger(env)?.counts(days, Date.now());
	// A preview may be newer than the shared data Worker, which then sends no `days`.
	return { days: [], versions: [], errors: [], ...counts };
}

/**
 * `POST /api/counts` adds one to an anonymous count (counts-protocol.ts), and
 * `POST /api/admin/counts` reads them, 404 unless an admin account asks. The caller's address
 * is only what the rate limit counts by, and the session cookie is not looked at. Previews
 * count nothing: the numbers are for the versions people use. Undefined for other paths.
 */
export async function handleCounts(
	request: Request,
	env: CountsEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname === ADMIN_COUNTS_API) {
		const auth = await getUser(request, env);
		if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
		if (request.method !== 'POST') return text('Method not allowed', 405);
		if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
		const days = countPeriod(await readBody(request));
		if (!days) return text('Bad request', 400);
		return Response.json(await readCounts(env, days), { headers: noStore });
	}
	if (url.pathname !== COUNTS_API) return undefined;
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	if (env.SHARE_LIMITS !== 'off' && !(await env.COUNTS.limit({ key: caller })).success)
		return text('Slow down', 429);
	const count = parseAppCount(await readBody(request));
	if (!count) return text('Bad request', 400);
	if (env.ENVIRONMENT !== 'preview') await gameLedger(env)?.count(count, Date.now());
	return new Response(null, { status: 204, headers: noStore });
}
