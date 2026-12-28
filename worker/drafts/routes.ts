/**
 * `/api/drafts/<item>/<device>` (src/lib/core/drafts/draft-protocol.ts): opens a Workshop item's
 * draft for a signed-in person. The draft itself asks whether they work on the item. No API key
 * reaches it, and no viewer, tester or beta code.
 */
import { DRAFTS_API, parseDraftPath } from '../../src/lib/core/drafts/draft-protocol.ts';
import { itemCallId } from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { getUser, isKeyRequest } from '../account/routes.ts';
import { fail } from '../friends/routes.ts';
import { clientAddress } from '../http.ts';
import { allowed, type LimitsEnv } from '../rate-limits.ts';
import { lookAgainAt, type ChannelsEnv } from '../voice-channel/look.ts';
import { workshop } from '../workshop-api.ts';
import {
	type DraftOpener,
	type ItemDraft,
	type ItemDraftEnv,
	OPENER_HEADER
} from './item-draft.ts';

export interface DraftRoutesEnv extends ItemDraftEnv, LimitsEnv {
	ROOM_JOINS: RateLimit;
}

const draftOf = (env: ItemDraftEnv, item: string): DurableObjectStub<ItemDraft> =>
	env.ITEM_DRAFTS.get(env.ITEM_DRAFTS.idFromName(item));

/** Handles `/api/drafts` and below; undefined for any other path. */
export async function handleDrafts(
	request: Request,
	env: DraftRoutesEnv,
	url: URL
): Promise<Response | undefined> {
	if (!url.pathname.startsWith(`${DRAFTS_API}/`)) return undefined;
	const target = parseDraftPath(url.pathname);
	const upgrade = request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
	// The session cookie goes with any page's socket to us: only our own pages may open one.
	if (!target || !upgrade || request.headers.get('Origin') !== url.origin) {
		return fail(404, 'Not found');
	}
	if (isKeyRequest(request)) return fail(403, 'This key can’t do that.');
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	if (!auth.user.username) return fail(409, 'Choose a username first.');
	if (!(await allowed(env, env.ROOM_JOINS, clientAddress(request)))) {
		return fail(429, 'Too many attempts. Wait a minute, then try again.');
	}
	const { username: name, icon } = auth.user;
	const opener: DraftOpener = { ...target, account: auth.userId, name, ...(icon && { icon }) };
	const headers = new Headers(request.headers);
	headers.set(OPENER_HEADER, encodeURIComponent(JSON.stringify(opener)));
	return draftOf(env, target.item).fetch(new Request(request, { headers }));
}

type DraftsAndCalls = ItemDraftEnv & Pick<ChannelsEnv, 'VOICE_CHANNELS'>;

/** Someone was taken off these items, or left them: drafts and calls ask who may still be there. */
export async function checkDrafts(env: DraftsAndCalls, items: readonly string[]): Promise<void> {
	await Promise.all(items.map((item) => draftOf(env, item).check()));
	await lookAgainAt(env, items.map(itemCallId));
}

/**
 * Takes these items down with `down`, their people's calls and their drafts: nothing of a draft stays. They end before,
 * so when that fails the items are still there to try again with, and after, in case someone
 * opened one in between.
 */
export async function withDrafts<T>(
	env: DraftsAndCalls,
	items: readonly string[],
	down: () => Promise<T>
): Promise<T> {
	const end = () => Promise.all(items.map((item) => draftOf(env, item).end()));
	await end();
	const done = await down();
	await end();
	await lookAgainAt(env, items.map(itemCallId));
	return done;
}

/** What an account's team works on: every item it published. */
export async function teamItems(env: ItemDraftEnv, account: string): Promise<string[]> {
	return ((await workshop(env)?.mine(account, null))?.published ?? []).map(({ id }) => id);
}

/** The drafts of the items an account published, for its copy of its data (account/export.ts). */
export async function draftsOf(
	env: ItemDraftEnv,
	items: readonly { id: string; name: string }[]
): Promise<object[]> {
	const drafts = await Promise.all(
		items.map(async ({ id, name }) => {
			const draft = (await draftOf(env, id).contents()) as object | undefined;
			return draft ? [{ item: id, name, ...draft }] : [];
		})
	);
	return drafts.flat();
}
