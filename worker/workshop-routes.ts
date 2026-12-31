/**
 * `/api/workshop/*` (src/lib/core/workshop/workshop.ts): anyone may list items, open an item's
 * page and download it; publishing, favourites, reviews, issues and taking an item down
 * need an account, and publishing, reviews and issues a username, since the app names who wrote them. Admins hide an item after a report, or
 * take any item down; a hidden item lists nowhere and downloads for nobody. A connector's list
 * is read from its site here (`workshop-connector.ts`), as is a script a collection links to in
 * Google Drive (`workshop-linked.ts`).
 */
import {
	maxPublish,
	parseItemPath,
	readPublish,
	workshopChecksum,
	WORKSHOP_API,
	WORKSHOP_LIST_API,
	WORKSHOP_MINE_API,
	WORKSHOP_PUBLISH_API,
	type WorkshopList,
	type WorkshopMine,
	type WorkshopPublishRequest,
	type WorkshopPublishResult,
	type WorkshopPage
} from '../src/lib/core/workshop/workshop.ts';
import {
	WORKSHOP_GAME_NAMES_API,
	type WorkshopGameNamesList
} from '../src/lib/core/workshop/workshop-game-names.ts';
import {
	WORKSHOP_OUTSIDE_API,
	type WorkshopOutside
} from '../src/lib/core/workshop/workshop-outside.ts';
import { WORKSHOP_BLOCKED_API } from '../src/lib/core/workshop/workshop-blocked.ts';
import { type CreditAnswer, readCreditAnswer } from '../src/lib/core/workshop/credited-accounts.ts';
import { foldName, readUncredit } from '../src/lib/core/workshop/item-credits.ts';
import { readAiChange } from '../src/lib/core/workshop/workshop-ai.ts';
import { parsePicturePath } from '../src/lib/core/workshop/workshop-pictures.ts';
import {
	type IssueTarget,
	parseIssuePath,
	readIssue,
	readReply
} from '../src/lib/core/workshop/workshop-issues.ts';
import {
	type InvitationAnswer,
	readAnswer,
	readPeopleChange,
	WORKSHOP_ANSWER_API,
	WORKSHOP_TEAM_API
} from '../src/lib/core/workshop/workshop-people.ts';
import {
	normaliseUsername,
	usernameKey
} from '../src/lib/core/protocol/account/account-protocol.ts';
import { readReview } from '../src/lib/core/workshop/workshop-reviews.ts';
import {
	getRequester,
	getUser,
	isKeyRequest,
	readBody,
	requesterMay,
	requesterMayItem,
	sameOriginJson
} from './account/routes.ts';
import type { KeyScope } from '../src/lib/core/protocol/account/account-keys.ts';
import { isSuspended, nameStub, userStub } from './account/objects.ts';
import { isAdmin, type AdminsEnv } from './admins.ts';
import type { ItemDraftEnv } from './drafts/item-draft.ts';
import { checkDrafts, withDrafts, teamItems } from './drafts/routes.ts';
import { fail, friendBook, json, type FriendsEnv } from './friends/routes.ts';
import { allowed } from './rate-limits.ts';
import type { PaymentEnv } from './payments/providers.ts';
import type { ShareEnv } from './share.ts';
import { roomForItems } from './storage-room.ts';
import { workshop, type WorkshopApi } from './workshop-api.ts';
import { asAdmin } from './workshop-log.ts';
import type { WorkshopAction } from '../src/lib/core/protocol/admin/act-protocol.ts';
import { handleFollows } from './workshop-follow-routes.ts';
import type { Reader } from './workshop-share.ts';
import {
	BETA_CODE_HEADER,
	readBetaCode,
	readShareChange
} from '../src/lib/core/workshop/workshop-share.ts';
import type { FoundAccount } from './workshop-credited.ts';
import type { Named } from './workshop-people.ts';
import { WORKSHOP_NUMBERS_API } from '../src/lib/core/workshop/workshop-numbers.ts';
import { connectorScripts } from './workshop-connector.ts';
import { linkedScript } from './workshop-linked.ts';
import { fileProblem } from './workshop-check.ts';
import { handleAchievements } from './workshop-achievement-routes.ts';
import { pictureState } from './pictures/state.ts';
import { tellOwner } from './pictures/tell-owner.ts';
import { refuseWords } from './stopped-words.ts';

export type WorkshopRoutesEnv = FriendsEnv &
	ItemDraftEnv &
	AdminsEnv &
	PaymentEnv &
	Pick<ShareEnv, 'SHARE_LOOKUPS' | 'SHARE_CREATES' | 'SHARE_LIMITS'> & {
		/** What a caller may have connectors ask their sites (`workshop-connector.ts`). */
		CONNECTOR_ASKS: RateLimit;
		/** Pictures of items in use, a page of them at a time. */
		CLOSE_UPS: RateLimit;
		/** `off` in tests: a connector never asks its site. */
		OTHER_SITES?: string;
		/** The app's own files: the official characters a published file is checked against. */
		ASSETS: Fetcher;
	};

const TOO_MANY = 'Too many attempts. Wait a minute, then try again.';

/**
 * The answer to a suspended account that posts here (Trevor, 2026-12-23): an item, a version, a
 * review, an issue, a reply or an invitation. It still reads, takes its own things down and leaves.
 */
async function refuseSuspended(
	env: WorkshopRoutesEnv,
	account: string
): Promise<Response | undefined> {
	return (await isSuspended(env, account))
		? fail(403, 'Your account is suspended, so you can’t post in the Workshop.')
		: undefined;
}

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
	if (!store) return fail(503, 'The Workshop isn’t available on this site.');

	if (path === WORKSHOP_LIST_API) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		return json({ items: await store.list() } satisfies WorkshopList);
	}

	if (path === WORKSHOP_GAME_NAMES_API) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		return json({ games: await store.gameNames() } satisfies WorkshopGameNamesList);
	}

	if (path === WORKSHOP_OUTSIDE_API) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		return json((await store.outside()) satisfies WorkshopOutside);
	}

	const counts = await handleAchievements(request, env, path, store);
	if (counts) return counts;
	const wanted = parsePicturePath(path);
	if (wanted) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		return picture(request, env, url, store, wanted);
	}

	const target = parseItemPath(path);
	const issue = parseIssuePath(path);
	const caller = request.headers.get('CF-Connecting-IP') ?? 'unknown';
	const keyed = isKeyRequest(request);
	// The beta code they entered for the item, which opens it and its beta versions. A wrong one
	// counts against the caller's tries, so nobody finds one by trying.
	const code = readBetaCode(request.headers.get(BETA_CODE_HEADER));
	if (code && !(await allowed(env, env.SHARE_LOOKUPS, caller))) return fail(429, TOO_MANY);
	/** Reads as anyone with the code may, then again as the signed-in account if that found nothing. */
	const asReader = async <T>(read: (reader: Reader) => Promise<T | undefined>) => {
		const found = await read({ code });
		if (found !== undefined) return found;
		// A key reads its own hidden items and betas with Versions, Read.
		const account =
			target && (await readerAccount(request, env, target.id, 'workshop.versions:read'));
		return account && (await read({ account, code }));
	};

	if (target && !target.action) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		if (keyed) {
			const page = await keyedPage(request, env, store, target.id, code);
			return page ? json(page) : fail(404, 'This is no longer in the Workshop.');
		}
		const auth = await getUser(request, env);
		const reader = { account: auth?.userId, code };
		// A hidden item's page is its author's and the admins'; admin is only asked when it matters.
		const page =
			(await store.page(target.id, reader)) ??
			(auth && (await isAdmin(env, url, auth))
				? await store.page(target.id, { ...reader, admin: true })
				: undefined);
		return page ? json(page) : fail(404, 'This is no longer in the Workshop.');
	}

	// A key reads every item's numbers at once, of those it reaches; one item's stay with a session.
	if (target?.action === 'numbers' || path === WORKSHOP_NUMBERS_API) {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		if (keyed) {
			const reader = !target && (await getRequester(request, env, 'workshop.items:read'));
			if (!reader) return fail(401, 'This key isn’t valid, or can’t read your items’ numbers.');
			const all = await store.numbers(reader.userId);
			return json({ ...all, items: all.items.filter(({ id }) => requesterMayItem(reader, id)) });
		}
		const auth = await getUser(request, env);
		if (!auth) return fail(401, 'Sign in first.');
		if (!target) return json(await store.numbers(auth.userId));
		const numbers =
			(await store.itemNumbers(target.id, auth.userId, false)) ??
			((await isAdmin(env, url, auth))
				? await store.itemNumbers(target.id, auth.userId, true)
				: undefined);
		return numbers ? json(numbers) : fail(404, 'This is no longer in the Workshop.');
	}

	if (target?.action === 'file') {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		if (!code && !(await allowed(env, env.SHARE_LOOKUPS, caller))) return fail(429, TOO_MANY);
		const file = await asReader((reader) => store.file(target.id, target.version, reader));
		return file ? json(file) : fail(404, 'This is no longer in the Workshop.');
	}

	if (target?.action === 'close-up') {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		if (!(await allowed(env, env.CLOSE_UPS, caller))) return fail(429, TOO_MANY);
		const shown = await asReader(async (reader) =>
			env.DATA?.closeUp(target.id, target.version, reader)
		);
		if (!shown) return fail(404, 'This is no longer in the Workshop.');
		// One version's never changes; a day, so one taken down goes. The newest may be another soon.
		const seconds = target.version === undefined ? 3600 : 86_400;
		return Response.json(shown, {
			headers: { 'Cache-Control': `private, max-age=${seconds}` }
		});
	}

	if (target?.action === 'connector' || target?.action === 'linked') {
		if (method !== 'GET') return fail(405, 'Method not allowed');
		// Tests fake this answer, as they do the other sites'.
		if (env.OTHER_SITES === 'off') return fail(503, 'Other sites are off');
		const account = (await getUser(request, env))?.userId;
		const ask = target.action === 'connector' ? connectorScripts : linkedScript;
		return ask(store, target, { account, code }, url.searchParams, () =>
			allowed(env, env.CONNECTOR_ASKS, caller)
		);
	}

	if (target?.action === 'download') {
		if (method !== 'POST') return fail(405, 'Method not allowed');
		// Rate limits key on the caller's address; it is not stored or logged by us.
		if (!code && !(await allowed(env, env.SHARE_LOOKUPS, caller))) return fail(429, TOO_MANY);
		// Says the device already had the item, so its creator's numbers call it an update.
		const held = (await readBody(request))?.held === true;
		const download = await asReader((reader) =>
			store.download(target.id, target.version, reader, held)
		);
		return download ? json(download) : fail(404, 'This is no longer in the Workshop.');
	}

	if (target?.action === 'code') {
		// Entering a beta code needs no account.
		if (method !== 'POST') return fail(405, 'Method not allowed');
		if (!(await allowed(env, env.SHARE_LOOKUPS, caller))) return fail(429, TOO_MANY);
		const entered = readBetaCode((await readBody(request))?.code);
		return entered && (await store.enterCode(target.id, entered))
			? json({ ok: true })
			: fail(404, 'This code doesn’t work.');
	}

	// Only someone who may open an item writes on it, and reads its issues; a key does neither.
	const writes = target?.action === 'favourite' || target?.action === 'review';
	if (issue || (writes && !isKeyRequest(request))) {
		const id = (issue ?? target)?.id ?? '';
		const auth = await getUser(request, env);
		const opens =
			(await store.opens(id, { account: auth?.userId, code })) ||
			(auth !== undefined && (await isAdmin(env, url, auth)));
		if (!opens) return fail(404, 'This is no longer in the Workshop.');
	}
	if (issue) return handleIssue(request, env, url, store, issue);

	if (method !== 'GET' && method !== 'POST') return fail(405, 'Method not allowed');
	const noAccess = () =>
		keyed ? fail(403, 'This key can’t do that.') : fail(401, 'Sign in first.');

	// Your own items, and publishing, are open to an API key with that scope (2026-12-19); a key
	// limited to some items sees and updates only those.
	if (path === WORKSHOP_MINE_API && method === 'GET') {
		const reader = await getRequester(request, env, 'workshop.items:read');
		if (!reader) return noAccess();
		const mine = await store.mine(reader.userId, reader.user.username);
		const readable = (items: WorkshopMine['published']) =>
			items.filter((item) => requesterMayItem(reader, item.id));
		return json({
			published: readable(mine.published),
			shared: readable(mine.shared),
			given: keyed ? [] : mine.given,
			// Favourites are their own part ('workshop.favourites:read').
			favourites: requesterMay(reader, 'workshop.favourites:read') ? mine.favourites : [],
			// Teams, invitations and who works on what stay with a signed-in session.
			teams: keyed ? [] : mine.teams,
			invitations: keyed ? [] : mine.invitations,
			betas: Object.fromEntries(
				Object.entries(mine.betas).filter(([id]) => requesterMayItem(reader, id))
			),
			collaborators: keyed ? {} : mine.collaborators,
			credited: keyed ? {} : mine.credited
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
		const item = readPublish(await readBody(request, maxPublish()));
		if (!item) return fail(400, 'This can’t be published.');
		// Publishing as a team and asking who is credited are a person's choices, never a key's.
		if (keyed && (item.as !== undefined || item.accounts)) return noAccess();
		const mayPublish =
			item.id === undefined
				? requesterMay(auth, 'workshop.items:write') && auth.workshopItems === null
				: requesterMay(auth, 'workshop.versions:write') && requesterMayItem(auth, item.id);
		if (!mayPublish) return noAccess();
		const refused = await refuseSuspended(env, accountId);
		if (refused) return refused;
		// What arrived is what the app checked and summed: nothing changed on the way.
		if ((await workshopChecksum(item.file, item.tests, item.languages)) !== item.checksum) {
			return fail(400, 'The upload didn’t finish. Try again.');
		}
		// The same checks the app runs before publishing, so the API can't list what it refuses.
		const problem = await fileProblem(item.kind, item.file);
		if (problem) return fail(400, `This can’t be published: ${problem}`);
		const { name, about, notes, file, languages, credits } = item;
		const words = refuseWords(name, about, notes, file, languages, credits);
		if (words) return words;
		const { id, as } = item;
		const room = await roomForItems(env, url, { to: 'publish', account: accountId, id, as });
		const by = { account: accountId, name: auth.user.username };
		const found = await findCredited(env, store, by, item);
		if (found instanceof Response) return found;
		return json(await store.publish(accountId, by.name, item, Date.now(), room, found));
	}

	// A key releases a beta with Versions write, and changes an item's sharing and AI statement
	// with Item pages write (Trevor, 2026-12-23), on the items it reaches.
	if (keyed && target && isItemChange(target.action) && method === 'POST') {
		const editor = await getRequester(request, env, ITEM_CHANGE_SCOPES[target.action]);
		if (!editor || !requesterMayItem(editor, target.id)) return noAccess();
		return changeItem(
			request,
			env,
			store,
			target.id,
			target.action,
			editor.userId,
			async () => false
		);
	}

	// Favourites, reviews, people, taking down and hiding stay with a signed-in session, never a key.
	if (keyed) return fail(403, 'This key can’t do that.');
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	const accountId = auth.userId;

	const follows = await handleFollows(request, env, path, store, accountId);
	if (follows) return follows;

	if (path === WORKSHOP_BLOCKED_API && method === 'GET') {
		const { blocked } = await friendBook(env, accountId).contents(Date.now());
		return json(await store.madeBy(blocked.map(({ id }) => id)));
	}

	if (path === WORKSHOP_TEAM_API && method === 'GET') return json(await store.team(accountId));

	const onTeam = path === WORKSHOP_TEAM_API;
	if (method === 'POST' && (onTeam || target?.action === 'people')) {
		if (!auth.user.username) return fail(409, 'Choose a username first.');
		const change = readPeopleChange(await readBody(request));
		// A team has members only, and every one of them is asked first.
		if (!change || (onTeam && (change.action === 'hand-over' || change.role))) {
			return fail(400, 'Bad request.');
		}
		const by: Named = { account: accountId, name: auth.user.username };
		let invitee: Named | undefined;
		if (change.action === 'invite') {
			const refused = await refuseSuspended(env, accountId);
			if (refused) return refused;
			if (!(await allowed(env, env.SHARE_CREATES, accountId))) return fail(429, TOO_MANY);
			if (env.FRIEND_LOOKUPS && !(await env.FRIEND_LOOKUPS.limit({ key: accountId })).success) {
				return fail(429, TOO_MANY);
			}
			invitee = await findInvitee(env, accountId, change.name);
		}
		const room =
			target && change.action === 'hand-over'
				? await roomForItems(env, url, { to: 'hand-over', id: target.id, name: change.name })
				: undefined;
		const changed =
			target === undefined
				? await store.changeTeam(by, change, invitee, Date.now())
				: await store.changePeople(by, target.id, change, invitee, Date.now(), room);
		if (changed !== 'gone' && changed.ok && change.action !== 'invite') {
			await checkDrafts(env, target ? [target.id] : await teamItems(env, accountId));
		}
		return changed === 'gone' ? fail(404, 'This is no longer in the Workshop.') : json(changed);
	}

	if (path === WORKSHOP_ANSWER_API && method === 'POST') {
		if (!auth.user.username) return fail(409, 'Choose a username first.');
		const body = await readBody(request);
		const answer = readCreditAnswer(body) ?? readAnswer(body);
		if (!answer) return fail(400, 'Bad request.');
		if (!(await store.answer(accountId, answer))) {
			return fail(404, 'This invitation no longer exists.');
		}
		if (!answer.accept) await checkDrafts(env, await itemsLeft(env, answer));
		return json({ ok: true });
	}

	if (target && isItemChange(target.action) && method === 'POST') {
		return changeItem(request, env, store, target.id, target.action, accountId, () =>
			isAdmin(env, url, auth)
		);
	}

	if (target?.action === 'favourite' && method === 'POST') {
		const on = (await readBody(request))?.on;
		if (typeof on !== 'boolean') return fail(400, 'Bad favourite.');
		const favourites = await store.favourite(accountId, target.id, on);
		if (favourites === undefined) return fail(404, 'This is no longer in the Workshop.');
		return json({ favourite: on, favourites });
	}

	if (target?.action === 'review' && method === 'POST') {
		if (!auth.user.username) return fail(409, 'Choose a username first.');
		if (!(await allowed(env, env.SHARE_CREATES, accountId))) return fail(429, TOO_MANY);
		const review = readReview(await readBody(request));
		if (!review) return fail(400, 'This review can’t be posted.');
		const refused = refuseWords(review) ?? (await refuseSuspended(env, accountId));
		if (refused) return refused;
		const after = await store.review(accountId, auth.user.username, target.id, review, Date.now());
		if (after === 'gone') return fail(404, 'This is no longer in the Workshop.');
		if (after === 'yours') return fail(403, 'You can’t review your own item.');
		return json(after);
	}

	if (target?.action === 'remove-review' && method === 'POST') {
		// Its writer deletes it; an admin may delete any after a report.
		const review = (await readBody(request))?.review;
		if (typeof review !== 'string') return fail(400, 'Bad request.');
		const after =
			(await store.removeReview(accountId, target.id, review)) ??
			((await isAdmin(env, url, auth))
				? await asAdmin(env, store, accountId, target.id, 'review-deleted', () =>
						store.removeReview(accountId, target.id, review, true)
					)
				: undefined);
		return after ? json(after) : fail(404, 'This review no longer exists.');
	}

	if (target?.action === 'remove' && method === 'POST') {
		// Its owner or their team takes it down; an admin may take down any item (Trevor, 2026-12-18).
		const manages = (await store.worksOn(accountId, target.id))?.manages;
		const removed =
			(manages || (await isAdmin(env, url, auth))) &&
			(await withDrafts(env, [target.id], async () =>
				manages
					? store.remove(accountId, target.id)
					: asAdmin(env, store, accountId, target.id, 'item-removed', () =>
							store.remove(accountId, target.id, true)
						)
			));
		return removed ? json({ ok: true }) : fail(404, 'This is no longer in the Workshop.');
	}

	if (target?.action === 'hide' && method === 'POST') {
		if (!(await isAdmin(env, url, auth))) return fail(404, 'Not found');
		const hidden = (await readBody(request))?.hidden;
		if (typeof hidden !== 'boolean') return fail(400, 'Bad request.');
		const action = hidden ? 'item-hidden' : 'item-shown';
		return (await asAdmin(env, store, accountId, target.id, action, () =>
			store.hide(target.id, hidden)
		))
			? json({ hidden })
			: fail(404, 'This is no longer in the Workshop.');
	}

	if (target?.action === 'uncredit' && method === 'POST') {
		if (!(await isAdmin(env, url, auth))) return fail(404, 'Not found');
		const name = readUncredit(await readBody(request));
		if (!name) return fail(400, 'Bad request.');
		return (await asAdmin(env, store, accountId, target.id, 'item-credit', () =>
			store.uncredit(target.id, name)
		))
			? json({ ok: true })
			: fail(404, 'Nobody with that name is credited here.');
	}

	if (target?.action === 'pick' && method === 'POST') {
		if (!(await isAdmin(env, url, auth))) return fail(404, 'Not found');
		const picked = (await readBody(request))?.picked;
		if (typeof picked !== 'boolean') return fail(400, 'Bad request.');
		const action = picked ? 'item-picked' : 'item-unpicked';
		return (await asAdmin(env, store, accountId, target.id, action, () =>
			store.pick(target.id, picked)
		))
			? json({ picked })
			: fail(404, 'Only an item that everyone can find in the Workshop can be picked.');
	}

	return fail(404, 'Not found');
}

/** One of an item's pictures; a hidden item's only for who works on it and admins. */
/**
 * The account reading item `id`: the signed-in one, or an API key's when it may do `need` and
 * reaches the item.
 */
async function readerAccount(
	request: Request,
	env: WorkshopRoutesEnv,
	id: string,
	need: KeyScope
): Promise<string | undefined> {
	const reader = await getRequester(request, env, need);
	return reader && requesterMayItem(reader, id) ? reader.userId : undefined;
}

/**
 * An item's page for an API key: as anyone sees it, or as its account does with Item pages, Read.
 * Betas also need Versions, Read, and the favourite Favourites, Read. Who was invited, added or
 * asked about a credit stays with a signed-in session.
 */
async function keyedPage(
	request: Request,
	env: WorkshopRoutesEnv,
	store: WorkshopApi,
	id: string,
	code: string | undefined
): Promise<WorkshopPage | undefined> {
	const account = await readerAccount(request, env, id, 'workshop.pages:read');
	const page = await store.page(id, { account, code });
	if (!page || !account) return page;
	const versions = await readerAccount(request, env, id, 'workshop.versions:read');
	const favourites = await readerAccount(request, env, id, 'workshop.favourites:read');
	return {
		...page,
		versions: versions ? page.versions : page.versions.filter(({ beta }) => !beta),
		favourite: favourites !== undefined && page.favourite,
		people: page.people.filter(({ accepted, role }) => accepted && role === 'collaborator'),
		credited: page.credited.filter(({ accepted }) => accepted)
	};
}

async function picture(
	request: Request,
	env: WorkshopRoutesEnv,
	url: URL,
	store: WorkshopApi,
	{ id, hash }: { id: string; hash: string }
): Promise<Response> {
	let found = await store.picture(id, hash);
	const state = found && (await pictureState(env, found.bytes, hash));
	// One the picture check held shows to who works on the item, and to nobody once an admin said no.
	const held = state !== undefined && state !== 'fine';
	if (found && held) await tellOwner(env, hash, found.owner, state);
	if (state === 'removed') found = undefined;
	else if (held) {
		const account = await readerAccount(request, env, id, 'workshop.pages:read');
		const theirs = account ? await store.picture(id, hash, { account }) : undefined;
		found = theirs?.theirs ? theirs : undefined;
	} else if (!found) {
		const account = await readerAccount(request, env, id, 'workshop.pages:read');
		if (account) found = await store.picture(id, hash, { account });
		const auth = found || isKeyRequest(request) ? undefined : await getUser(request, env);
		if (auth && (await isAdmin(env, url, auth))) {
			found = await store.picture(id, hash, { admin: true });
		}
	}
	if (!found) return fail(404, 'This picture is no longer in the Workshop.');
	return new Response(found.bytes, {
		headers: {
			'Content-Type': found.type,
			'X-Content-Type-Options': 'nosniff',
			'Content-Security-Policy': "default-src 'none'",
			// Its address names its bytes, so it never changes; a day, so a hidden one goes.
			'Cache-Control': found.open && !held ? 'public, max-age=86400' : 'private, no-store'
		}
	});
}

/** What each change to a published item needs of a key. */
const ITEM_CHANGE_SCOPES = {
	release: 'workshop.versions:write',
	share: 'workshop.pages:write',
	ai: 'workshop.pages:write'
} as const satisfies Record<string, KeyScope>;
type ItemChange = keyof typeof ITEM_CHANGE_SCOPES;
const isItemChange = (action: string | undefined): action is ItemChange =>
	action !== undefined && Object.hasOwn(ITEM_CHANGE_SCOPES, action);

/** Releases a beta, or changes an item's sharing or AI statement, as `accountId`. */
async function changeItem(
	request: Request,
	env: WorkshopRoutesEnv,
	store: WorkshopApi,
	id: string,
	action: ItemChange,
	accountId: string,
	admin: () => Promise<boolean>
): Promise<Response> {
	if (action === 'share') {
		const change = readShareChange(await readBody(request));
		if (!change) return fail(400, 'Bad request.');
		// Showing it to fewer people is no post.
		const narrower = 'access' in change ? change.access === 'people' : change.code === 'off';
		const refused = narrower ? undefined : await refuseSuspended(env, accountId);
		if (refused) return refused;
		const shared = await store.share(accountId, id, change);
		return shared ? json(shared) : fail(404, 'This is no longer in the Workshop.');
	}
	if (action === 'release') {
		const version = (await readBody(request))?.version;
		if (!Number.isInteger(version)) return fail(400, 'Bad request.');
		const refused = await refuseSuspended(env, accountId);
		if (refused) return refused;
		return (await store.release(accountId, id, version as number, Date.now()))
			? json({ ok: true })
			: fail(404, 'This version can’t be released.');
	}
	// Whoever works on it says so, and an admin corrects a false statement after a report.
	const parts = readAiChange(await readBody(request));
	if (!parts) return fail(400, 'Bad request.');
	const stated =
		(await store.stateAi(accountId, id, parts)) ||
		((await admin()) &&
			(await asAdmin(env, store, accountId, id, 'item-ai', () =>
				store.stateAi(accountId, id, parts, true)
			)));
	return stated ? json({ ok: true }) : fail(404, 'This can’t be changed.');
}

/**
 * The account an invitation names. Nobody, and an account that can't be asked by this one
 * (it blocked them, or isn't found by username), read the same, as friend requests do.
 */
async function findInvitee(
	env: WorkshopRoutesEnv,
	by: string,
	name: string
): Promise<Named | undefined> {
	const username = normaliseUsername(name);
	const account = username && (await nameStub(env, usernameKey(username)).holder());
	if (!account || !(await friendBook(env, account).mayBeAskedBy(by))) return undefined;
	const user = await userStub(env, account).profile();
	return user?.username ? { account, name: user.username } : undefined;
}

/** The items someone no longer works on after this answer: one, or all of a team's. */
async function itemsLeft(
	env: WorkshopRoutesEnv,
	answer: InvitationAnswer | CreditAnswer
): Promise<string[]> {
	if ('team' in answer) {
		const team = await nameStub(env, usernameKey(answer.team)).holder();
		return team ? teamItems(env, team) : [];
	}
	return 'item' in answer ? [answer.item] : [];
}

/**
 * The accounts a publish adds to its credits, looked up as an invitation's is, with the same limit
 * on each: one of its author's own needs no asking. A response when one can't be.
 */
async function findCredited(
	env: WorkshopRoutesEnv,
	store: WorkshopApi,
	by: Named,
	{ id, accounts = [] }: WorkshopPublishRequest
): Promise<FoundAccount[] | Response> {
	const there = id === undefined || !accounts.length ? [] : await store.credited(id, by.account);
	const same = (a: string, b: string) => foldName(a) === foldName(b);
	const found: FoundAccount[] = [];
	for (const { name, user } of accounts) {
		if (there.some((other) => same(other.name, name) && same(other.user, user))) continue;
		if (same(user, by.name)) {
			found.push({ name, user: by.name, account: by.account });
			continue;
		}
		if (env.FRIEND_LOOKUPS && !(await env.FRIEND_LOOKUPS.limit({ key: by.account })).success) {
			return fail(429, TOO_MANY);
		}
		const asked = await findInvitee(env, by.account, user);
		if (!asked)
			return json({ ok: false, reason: 'who', who: user } satisfies WorkshopPublishResult);
		found.push({ name, user: asked.name, account: asked.account });
	}
	return found;
}

/**
 * An item's issues: anyone reads one; opening, answering, closing and deleting stay with a
 * signed-in session, never a key.
 */
async function handleIssue(
	request: Request,
	env: WorkshopRoutesEnv,
	url: URL,
	store: WorkshopApi,
	{ id, n, action }: IssueTarget
): Promise<Response> {
	const gone = () => fail(404, 'This is no longer in the Workshop.');
	if (request.method === 'GET') {
		if (n === undefined || action) return fail(405, 'Method not allowed');
		const reader = await getUser(request, env);
		const thread = await store.issue(id, n, reader?.userId);
		return thread ? json(thread) : gone();
	}
	if (request.method !== 'POST') return fail(405, 'Method not allowed');
	if (isKeyRequest(request)) return fail(403, 'This key can’t do that.');
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	const { userId, user } = auth;
	const body = await readBody(request);
	/** Tries as this account, then again as an admin if it is one. */
	const orAdmin = async (action: WorkshopAction, change: (admin: boolean) => Promise<boolean>) =>
		(await change(false)) ||
		((await isAdmin(env, url, auth)) &&
			(await asAdmin(env, store, userId, id, action, () => change(true))));
	const answer = async (number: number) => {
		const thread = await store.issue(id, number, userId);
		return thread ? json(thread) : gone();
	};

	if (n === undefined || action === 'reply') {
		if (!user.username) return fail(409, 'Choose a username first.');
		if (!(await allowed(env, env.SHARE_CREATES, userId))) return fail(429, TOO_MANY);
		const refused = refuseWords(body?.title, body?.text) ?? (await refuseSuspended(env, userId));
		if (refused) return refused;
		if (n === undefined) {
			const issue = readIssue(body);
			if (!issue) return fail(400, 'This issue can’t be posted.');
			const opened = await store.openIssue(userId, user.username, id, issue, Date.now());
			return opened === undefined ? gone() : answer(opened);
		}
		const text = readReply(body);
		if (!text) return fail(400, 'This reply can’t be posted.');
		return (await store.reply(userId, user.username, id, n, text, Date.now())) ? answer(n) : gone();
	}

	if (action === 'state') {
		const open = body?.open;
		if (typeof open !== 'boolean') return fail(400, 'Bad request.');
		return (await orAdmin(open ? 'issue-opened' : 'issue-closed', (admin) =>
			store.setIssueOpen(userId, id, n, open, admin)
		))
			? answer(n)
			: gone();
	}

	if (action === 'remove') {
		const reply = body?.reply;
		if (reply !== undefined && typeof reply !== 'string') return fail(400, 'Bad request.');
		return (await orAdmin('issue-deleted', (admin) =>
			store.removeFromIssue(userId, id, n, reply, admin)
		))
			? json({ ok: true })
			: gone();
	}

	return fail(405, 'Method not allowed');
}
