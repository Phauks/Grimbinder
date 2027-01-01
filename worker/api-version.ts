/**
 * The API's versioned addresses (Trevor, 2026-12-26: "Make sure it is linked to an API version"):
 * `/api/v1/…` serves the calls the API page describes and no others, each by the route the app
 * itself uses. The app's own addresses may change with any deploy; what these promise is in
 * api-guide/version.ts.
 */
import { ALL_API_CALLS } from '../src/lib/core/api-guide/index.ts';
import { API_BASE } from '../src/lib/core/api-guide/version.ts';
import { isKeyRequest } from './account/routes.ts';
import { fail } from './friends/routes.ts';
import { clientAddress } from './http.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';

export type ApiVersionEnv = LimitsEnv & { API_USES: RateLimit };

const VERSIONED = /^\/api\/v\d+(\/|$)/;

/** Each call's method and the addresses it answers, `<…>` standing for one part of them. */
const CALLS = ALL_API_CALLS.flatMap(({ calls }) => calls).map(({ method, path, orAt, needs }) => ({
	method,
	needs,
	paths: [path, ...(orAt ? [orAt] : [])].map(
		(each) => new RegExp(`^${each.replaceAll(/<[^>]+>/g, '[^/]+')}$`)
	)
}));

/**
 * The request as the app's own routes take it, when it is for a versioned address; an answer when
 * that address has no such call; undefined for every other address.
 */
export async function versionedRequest(
	request: Request,
	env: ApiVersionEnv,
	url: URL
): Promise<Request | Response | undefined> {
	if (!VERSIONED.test(url.pathname)) return undefined;
	const here = CALLS.filter(({ paths }) => paths.some((path) => path.test(url.pathname)));
	if (!here.length) return fail(404, 'The API has no such call.');
	const call = here.find(({ method }) => method === request.method);
	if (!call) return fail(405, 'Method not allowed');
	if (!(await allowed(env, env.API_USES, clientAddress(request)))) {
		return fail(429, 'Too many calls. Wait a minute, then try again.');
	}
	// The app's own pages use their own addresses, so a session's cookie counts for nothing here:
	// it is taken off below.
	if (call.needs !== 'none' && !isKeyRequest(request)) return fail(401, 'This call needs a key.');
	const own = new URL(url);
	own.pathname = `/api${url.pathname.slice(API_BASE.length)}`;
	const asked = new Request(own, request);
	asked.headers.delete('Cookie');
	return asked;
}
