/**
 * `/api/workshop/*` (src/lib/core/workshop/workshop.ts): anyone may list items, open an item's
 * page and download it; publishing, favourites and taking an item down need an account, and
 * publishing a username, since Search names the author. Admins hide an item after a report, or
 * take any item down; a hidden item lists nowhere and downloads for nobody. A connector's list
 * is read from its site here (`workshop-connector.ts`).
 */
import {
	MAX_ABOUT,
	MAX_ART_FILE,
	MAX_NOTES,
	MAX_TESTS,
	parseItemPath,
	readPublish,
	workshopChecksum,
	WORKSHOP_API,
	WORKSHOP_LIST_API,
	WORKSHOP_MINE_API,
	WORKSHOP_PUBLISH_API,
	type WorkshopList,
	type WorkshopMine
} from '../src/lib/core/workshop/workshop.ts';
import {
	getRequester,
	getUser,
	isKeyRequest,
	readBody,
	requesterMay,
	requesterMayItem,
	sameOriginJson
} from './account/routes.ts';
import { isAdmin, type AdminsEnv } from './admins.ts';
import { fail, json, type FriendsEnv } from './friends/routes.ts';
import { allowed } from './rate-limits.ts';
import type { ShareEnv } from './share.ts';
import { workshop } from './workshop.ts';
import { connectorScripts } from './workshop-connector.ts';
import { fileProblem } from './workshop-check.ts';

export type WorkshopRoutesEnv = FriendsEnv &
	AdminsEnv &
	Pick<ShareEnv, 'SHARE_LOOKUPS' | 'SHARE_CREATES' | 'SHARE_LIMITS'> & {
		/** `off` in tests: a connector never asks its site. */
		OTHER_SITES?: string;
		/** The app's own files: the official characters a published file is checked against. */
		ASSETS: Fetcher;
	};

const TOO_MANY = 'Too many tries. Wait a minute and try again.';

/** Handles `/api/workshop` and below; undefined for any other path. */
export async function handleWorkshop(
	request: Request,
	env: WorkshopRoutesEnv,
	url: URL
): Promise<Response | undefined> {
	const path = url.pathname;
	if (!path.startsWith(`${WORKSHOP_API}/`)) return undefined;
	const method = request.method;
	// An API key comes from outside the app on purpose (a script or an agent); it carries no
	// cookie, so it needs no Origin check, and it reaches only what its scopes allow.
	if (method !== 'GET' && !isKeyRequest(request) && !sameOriginJson(request, url)) {
		return fail(403, 'This request must come from the app.');
	}
	const store = workshop(env);
	if (!store) return fail(503, 'The Workshop is not available on this site.');

	if (path === WORKSHOP_LIST_API) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		return json({ items: await store.list() } satisfies WorkshopList);
	}

	const target = parseItemPath(path);
	if (target && !target.action) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		const auth = await getUser(request, env);
		// A hidden item's page is its author's and the admins'; admin is only asked when it matters.
		const page =
			(await store.page(target.id, auth?.userId)) ??
			(auth && (await isAdmin(env, url, auth.user.email))
				? await store.page(target.id, auth.userId, true)
				: undefined);
		return page ? json(page) : fail(404, 'This is no longer in the Workshop.');
	}

	if (target?.action === 'file') {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
		if (!(await allowed(env, env.SHARE_LOOKUPS, caller))) return fail(429, TOO_MANY);
		const file = await store.file(target.id, target.version);
		return file ? json(file) : fail(404, 'This is no longer in the Workshop.');
	}

	if (target?.action === 'connector') {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		// Tests fake this answer, as they do the other sites'.
		if (env.OTHER_SITES === 'off') return fail(503, 'Other sites are off');
		const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
		if (!(await allowed(env, env.SHARE_LOOKUPS, caller))) return fail(429, TOO_MANY);
		return connectorScripts(store, target);
	}

	if (target?.action === 'download') {
		if (method !== 'POST') return fail(405, 'Method not allowed');
		// Rate limits key on the caller's address; it is not stored or logged by us.
		const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
		if (!(await allowed(env, env.SHARE_LOOKUPS, caller))) return fail(429, TOO_MANY);
		const download = await store.download(target.id, target.version);
		return download ? json(download) : fail(404, 'This is no longer in the Workshop.');
	}

	if (method !== 'GET' && method !== 'POST') return fail(405, 'Method not allowed');
	const keyed = isKeyRequest(request);
	const noAccess = () =>
		keyed ? fail(403, 'This key cannot do that.') : fail(401, 'Sign in first.');

	// Your own items, and publishing, are open to an API key with that scope (2026-12-19); a key
	// limited to some items sees and updates only those.
	if (path === WORKSHOP_MINE_API && method === 'GET') {
		const reader = await getRequester(request, env, 'workshop.items:read');
		if (!reader) return noAccess();
		const mine = await store.mine(reader.userId);
		return json({
			published: mine.published.filter((item) => requesterMayItem(reader, item.id)),
			// Favourites are their own part ('workshop.favourites:read').
			favourites: requesterMay(reader, 'workshop.favourites:read') ? mine.favourites : []
		} satisfies WorkshopMine);
	}

	if (path === WORKSHOP_PUBLISH_API && method === 'POST') {
		// A new item needs 'workshop.items:write', a new version 'workshop.versions:write'; which
		// one this is shows only in the body, so either lets the request in this far.
		const auth =
			(await getRequester(request, env, 'workshop.items:write')) ??
			(await getRequester(request, env, 'workshop.versions:write'));
		if (!auth) return noAccess();
		const accountId = auth.userId;
		if (!auth.user.username) return fail(409, 'Choose a username first.');
		if (!(await allowed(env, env.SHARE_CREATES, accountId))) return fail(429, TOO_MANY);
		// An art pack's file may be the largest an item may hold; with a tests file beside it, the
		// rest of the request is short.
		const item = readPublish(
			await readBody(request, MAX_ART_FILE + MAX_TESTS + MAX_ABOUT + MAX_NOTES + 10_000)
		);
		if (!item) return fail(400, 'This cannot be published.');
		const mayPublish =
			item.id === undefined
				? requesterMay(auth, 'workshop.items:write') && auth.workshopItems === null
				: requesterMay(auth, 'workshop.versions:write') && requesterMayItem(auth, item.id);
		if (!mayPublish) return noAccess();
		// What arrived is what the app checked and summed: nothing changed on the way.
		if ((await workshopChecksum(item.file, item.tests)) !== item.checksum) {
			return fail(400, 'This did not arrive whole. Try again.');
		}
		// The same checks the app runs before publishing, so the API can't list what it refuses.
		const problem = await fileProblem(env.ASSETS, url, item.kind, item.file);
		if (problem) return fail(400, `This cannot be published: ${problem}`);
		return json(await store.publish(accountId, auth.user.username, item, Date.now()));
	}

	// Favourites, taking down and hiding stay with a signed-in session, never a key.
	if (keyed) return fail(403, 'This key cannot do that.');
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	const accountId = auth.userId;

	if (target?.action === 'favourite' && method === 'POST') {
		const on = (await readBody(request))?.on;
		if (typeof on !== 'boolean') return fail(400, 'Bad favourite.');
		const favourites = await store.favourite(accountId, target.id, on);
		if (favourites === undefined) return fail(404, 'This is no longer in the Workshop.');
		return json({ favourite: on, favourites });
	}

	if (target?.action === 'remove' && method === 'POST') {
		// Its author takes it down; an admin may take down any item (Trevor, 2026-12-18).
		const removed =
			(await store.remove(accountId, target.id)) ||
			((await isAdmin(env, url, auth.user.email)) &&
				(await store.remove(accountId, target.id, true)));
		return removed ? json({ ok: true }) : fail(404, 'This is no longer in the Workshop.');
	}

	if (target?.action === 'hide' && method === 'POST') {
		if (!(await isAdmin(env, url, auth.user.email))) return fail(404, 'Not found');
		const hidden = (await readBody(request))?.hidden;
		if (typeof hidden !== 'boolean') return fail(400, 'Bad request.');
		return (await store.hide(target.id, hidden))
			? json({ hidden })
			: fail(404, 'This is no longer in the Workshop.');
	}

	return fail(404, 'Not found');
}
