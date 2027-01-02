/**
 * `/api/friends/*` (plan F1): the signed-in account's friends, requests and blocks.
 *
 * Another account is reached only by its exact username, never listed or searched by part
 * of a name. After that, the app names it by its id, and every action checks the id is
 * already on this account's book, so an id alone can't be used to reach anyone. Block also takes
 * a username, whose profile anyone can open.
 */
import {
	friendActionApi,
	FRIEND_REQUESTS_API,
	FRIEND_SETTINGS_API,
	FRIENDS_API,
	FRIEND_PRESENCE_API,
	FRIEND_RECENT_API,
	FRIEND_ROOM_BLOCKS_API,
	FRIEND_SEAT_API,
	isFriendAction,
	type RecentPlayer,
	type SeatFriendResponse,
	type SeatFriendState,
	type FriendAccount,
	type FriendsResponse,
	type RequestResponse,
	type WaitingCounts
} from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import {
	normaliseUsername,
	usernameKey,
	type ApiError
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import type { ReportBoxEnv } from '../report-box.ts';
import { getUser, isKeyRequest, readBody, sameOriginJson } from '../account/routes.ts';
import { nameStub, userStub, type AccountEnv } from '../account/objects.ts';
import type { DiscordEnv } from '../discord/group-posts.ts';
import type { ScheduleRinger } from '../schedule-ringer.ts';
import { remote, type DataBinding } from '../shared-data.ts';
import type { PushEnv } from '../push.ts';
import { normaliseRoomCode } from '../../src/lib/core/sync/room-code.ts';
import type { Room } from '../room.ts';
import type { GamePlayer } from '../../src/lib/core/protocol/friends/friend-rules.ts';
import type { BookEntry, FriendBook, RecentEntry } from './book.ts';
import type { FriendGroup } from './group.ts';
import { handleAsk } from './ask.ts';
import { handleGroups, leaveGroups, requestsToAnswer } from './groups.ts';
import { handleInvitePush } from './invite-push.ts';
import { friendInvites, handleInvites } from './invites.ts';
import { handleKeyFriends } from './keys.ts';
import type { PaymentEnv } from '../payments/providers.ts';
import { friendLooks, handleFriendPicture } from './looks.ts';
import { friendsPresence, handleFriendRoom, showsPresence } from './presence.ts';
import { roomBlocks } from './room-blocks.ts';
import { handleFriendScripts } from './scripts.ts';
import { endSharing } from './shared-plan.ts';
import { lookAgainFor, type ChannelsEnv } from '../voice-channel/look.ts';
import type { WebhooksEnv } from '../webhooks/tell.ts';

export interface FriendsEnv
	extends
		AccountEnv,
		PaymentEnv,
		PushEnv,
		DiscordEnv,
		Pick<ReportBoxEnv, 'REPORTS'>,
		ChannelsEnv,
		WebhooksEnv {
	FRIEND_BOOKS: DurableObjectNamespace<FriendBook>;
	/** Groups by join code (plan F6). */
	FRIEND_GROUPS: DurableObjectNamespace<FriendGroup>;
	/** Requests by username per account, so usernames can't be tried one after another. */
	FRIEND_LOOKUPS?: RateLimit;
	DATA?: DataBinding;
	/** Scheduled games' reminders (plan M171), which groups and deleted accounts change too. */
	SCHEDULE_RINGERS: DurableObjectNamespace<ScheduleRinger>;
	/** Live rooms, for adding a player from a game (plan F2). */
	ROOMS: DurableObjectNamespace<Room>;
}

/** What reaching friend books needs: not the rooms. */
export type BookEnv = Pick<FriendsEnv, 'FRIEND_BOOKS' | 'DATA'>;

/** An account's friend book: the shared data Worker's when bound, else this Worker's own. */
export function friendBook(env: BookEnv, accountId: string): DurableObjectStub<FriendBook> {
	if (env.DATA) return remote(env.DATA, 'friends', accountId);
	return env.FRIEND_BOOKS.get(env.FRIEND_BOOKS.idFromName(accountId));
}

/**
 * Whether either of two accounts blocks the other. Asked before one may reach the other; never
 * tell either which of them it was. The one check for it: ask it, don't build another.
 */
export async function eitherBlocks(env: BookEnv, a: string, b: string): Promise<boolean> {
	const [mine, theirs] = await Promise.all([
		friendBook(env, a).relationTo(b),
		friendBook(env, b).relationTo(a)
	]);
	return mine.blocked || theirs.blocked;
}

export function json(body: unknown, status = 200): Response {
	return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function fail(status: number, error: string): Response {
	return json({ error } satisfies ApiError, status);
}

/** Each entry with its account's username and icon; accounts deleted since are left out. */
export async function describe(env: FriendsEnv, entries: BookEntry[]): Promise<FriendAccount[]> {
	const found = await Promise.all(
		entries.map(async ({ id, at }) => {
			const user = await userStub(env, id).profile();
			return user ? { id, username: user.username, icon: user.icon, at } : undefined;
		})
	);
	return found.filter((account) => account !== undefined);
}

export async function contents(
	env: FriendsEnv,
	accountId: string,
	/** Without it friends' marks are left out, as in a download of the account's data. */
	url?: URL
): Promise<FriendsResponse> {
	const mine = friendBook(env, accountId);
	const book = await mine.contents(Date.now());
	const [
		friends,
		incoming,
		outgoing,
		blocked,
		recent,
		invites,
		presence,
		looks,
		showPresence,
		counts
	] = await Promise.all([
		describe(env, book.friends),
		describe(env, book.incoming),
		describe(env, book.outgoing),
		describe(env, book.blocked),
		recentPlayers(env, accountId, book),
		friendInvites(env, accountId),
		friendsPresence(env, book.friends),
		friendLooks(env, book.friends, url),
		showsPresence(env, accountId),
		waitingCounts(env, accountId)
	]);
	// Rows for accounts deleted since go, so nothing is kept about them. A closed one may come back.
	const shown = new Set([...friends, ...incoming, ...outgoing, ...blocked].map(({ id }) => id));
	const listed = [...book.friends, ...book.incoming, ...book.outgoing, ...book.blocked];
	await Promise.all(
		listed
			.filter(({ id }) => !shown.has(id))
			.map(async ({ id }) => {
				if ((await userStub(env, id).standing()).state === 'gone') await mine.forget(id);
			})
	);
	return {
		friends,
		incoming,
		outgoing,
		blocked,
		findable: book.findable,
		recent,
		invites,
		presence,
		looks,
		showPresence,
		counts
	};
}

/** What else waits for an answer, for the menu's counts: the lists themselves load with their pages. */
async function waitingCounts(env: FriendsEnv, accountId: string): Promise<WaitingCounts> {
	const [scripts, groupRequests] = await Promise.all([
		friendBook(env, accountId).inbox(),
		requestsToAnswer(env, accountId)
	]);
	return { scripts: scripts.length, groupRequests };
}

/**
 * Recent players (plan F3), each with whether they can be added, as a seat answers. Someone
 * who turned off being found is left out, as a seat shows them unavailable. Empty while the
 * shared data Worker is older than this app.
 */
async function recentPlayers(
	env: FriendsEnv,
	accountId: string,
	book: { friends: BookEntry[]; outgoing: BookEntry[] }
): Promise<RecentPlayer[]> {
	let entries: RecentEntry[];
	try {
		entries = await friendBook(env, accountId).recent();
	} catch {
		return [];
	}
	const friends = new Set(book.friends.map((entry) => entry.id));
	const asked = new Set(book.outgoing.map((entry) => entry.id));
	const found = await Promise.all(
		entries.map(async ({ id, at, name, games }) => {
			const friend = friends.has(id);
			const [user, findable] = await Promise.all([
				userStub(env, id).profile(),
				friend ? true : friendBook(env, id).isFindable()
			]);
			if (!user || !findable) return undefined;
			const state: SeatFriendState = friend ? 'friends' : asked.has(id) ? 'requested' : 'add';
			const player: RecentPlayer = {
				id,
				username: user.username,
				icon: user.icon,
				at,
				games,
				state
			};
			return name ? { ...player, name } : player;
		})
	);
	return found.filter((player) => player !== undefined);
}

/** Whether the account may look someone up by name again this minute; it counts as one. */
export const lookupsLeft = async (env: FriendsEnv, accountId: string): Promise<boolean> =>
	!env.FRIEND_LOOKUPS || (await env.FRIEND_LOOKUPS.limit({ key: accountId })).success;

/** Asks the account holding `username`; refusals read the same whether or not it exists. */
export async function sendRequest(
	env: FriendsEnv,
	accountId: string,
	hasUsername: boolean,
	username: string,
	url: URL
): Promise<RequestResponse> {
	if (!hasUsername) return { ok: false, reason: 'no-username' };
	const other = await nameStub(env, usernameKey(username)).holder();
	if (other === accountId) return { ok: false, reason: 'self' };
	if (
		!other ||
		!(await friendBook(env, other).isFindable()) ||
		!(await userStub(env, other).profile())
	) {
		return { ok: false, reason: 'not-found' };
	}
	return requestAccount(env, accountId, other, url);
}

/** Asks `other`, already found and findable, on behalf of `accountId`. */
async function requestAccount(
	env: FriendsEnv,
	accountId: string,
	other: string,
	url?: URL
): Promise<RequestResponse> {
	const now = Date.now();
	const sent = await friendBook(env, accountId).send(other, now);
	if (!sent.ok) return sent;
	let friends = false;
	if (sent.next === 'befriend') {
		friends = await friendBook(env, other).befriend(accountId, now);
		if (!friends) await friendBook(env, accountId).unfriend(other);
	} else if (await friendBook(env, other).receive(accountId, now)) {
		// Both had asked: the asker's side becomes a friendship too.
		await friendBook(env, accountId).befriend(other, now);
		friends = true;
	}
	return {
		ok: true,
		outcome: friends ? 'friends' : 'sent',
		friends: await contents(env, accountId, url)
	};
}

/**
 * The player in a live room's seat, or its Storyteller (plan F2): only someone whose own account is in that room
 * may look or ask, and "Let people find me by username" covers games too (Trevor, 2026-10-29).
 */
async function seatFriend(
	env: FriendsEnv,
	accountId: string,
	hasUsername: boolean,
	body: Record<string, unknown> | undefined
): Promise<SeatFriendResponse> {
	const unavailable: SeatFriendResponse = { state: 'unavailable' };
	const code = typeof body?.code === 'string' ? normaliseRoomCode(body.code) : undefined;
	const seatId = body?.seatId;
	const target =
		body?.storyteller === true
			? ({ storyteller: true } as const)
			: typeof seatId === 'string'
				? { seatId }
				: undefined;
	if (!code || !target) return unavailable;
	const other = await env.ROOMS.get(env.ROOMS.idFromName(code)).friendSeat(accountId, target);
	if (!other) return unavailable;
	if (other === 'self') return { state: 'self' };
	if (body?.block !== true) {
		return friendState(env, accountId, hasUsername, other, body?.send === true);
	}
	// Refused where Add friend is, so a block never says more about them than that does.
	const { state } = await friendState(env, accountId, hasUsername, other, false);
	if (state !== 'unavailable') await act(env, accountId, 'block', other);
	return unavailable;
}

/** Someone on Recent players (plan F3), answered as a seat is: only those really there. */
async function recentFriend(
	env: FriendsEnv,
	accountId: string,
	hasUsername: boolean,
	body: Record<string, unknown> | undefined
): Promise<SeatFriendResponse> {
	const other = body?.recent;
	if (typeof other !== 'string' || !(await friendBook(env, accountId).playedWith(other))) {
		return { state: 'unavailable' };
	}
	return friendState(env, accountId, hasUsername, other, body?.send === true);
}

/** Whether `other`, met in a game, can be added; with `send`, asks them. */
async function friendState(
	env: FriendsEnv,
	accountId: string,
	hasUsername: boolean,
	other: string,
	send: boolean
): Promise<SeatFriendResponse> {
	const unavailable: SeatFriendResponse = { state: 'unavailable' };
	const relation = await friendBook(env, accountId).relationTo(other);
	if (relation.friend) return { state: 'friends' };
	if (relation.blocked || !(await friendBook(env, other).isFindable())) return unavailable;
	if (relation.outgoing) return { state: 'requested' };
	if (!send) return { state: 'add' };
	if (!hasUsername) return { state: 'add', refused: 'no-username' };
	const answer = await requestAccount(env, accountId, other);
	if (!answer.ok) return { state: 'add', refused: answer.reason };
	return { state: answer.outcome === 'friends' ? 'friends' : 'requested' };
}

/**
 * Blocks another account, whoever checked that this one may: the friendship and requests end, and
 * neither shares the other's Pro plan any more.
 */
export async function blockAccount(
	env: AccountEnv & BookEnv & Partial<ChannelsEnv>,
	me: string,
	other: string
): Promise<void> {
	await friendBook(env, me).block(other, Date.now());
	const theirs = friendBook(env, other);
	await theirs.drop(me);
	await theirs.blockedBy(me, true);
	await lookAgainFor(env, me);
	// Last, so a plan that can't be reached never stops a block.
	await endSharing(env, me, other);
}

/** Runs one action on another account already on this account's book. */
export async function act(env: FriendsEnv, accountId: string, action: string, other: string) {
	const mine = friendBook(env, accountId);
	const theirs = () => friendBook(env, other);
	const now = Date.now();
	switch (action) {
		case 'accept':
			if ((await mine.accept(other, now)) && !(await theirs().befriend(accountId, now))) {
				await mine.unfriend(other);
			}
			return;
		case 'decline':
			return mine.decline(other, now);
		case 'cancel':
		case 'remove':
			await (action === 'cancel' ? mine.cancel(other) : mine.unfriend(other));
			await theirs().drop(accountId);
			if (action === 'remove') await endSharing(env, accountId, other);
			return;
		case 'block':
			return blockAccount(env, accountId, other);
		case 'unblock':
			await mine.unblock(other);
			await theirs().blockedBy(accountId, false);
			return lookAgainFor(env, accountId);
	}
}

/**
 * A game in a room ended (plan F3): each signed-in player there remembers the others. Each
 * book's write is safe to repeat, and one failing doesn't stop the rest.
 */
export async function recordGame(env: BookEnv, game: string, players: GamePlayer[]) {
	if (players.length < 2) return;
	const now = Date.now();
	await Promise.allSettled(
		players.map((player) =>
			friendBook(env, player.id).played(
				game,
				players.filter((other) => other.id !== player.id),
				now
			)
		)
	);
}

/** Called when an account is deleted: every account it was linked to forgets it. */
export async function forgetFriends(env: FriendsEnv, accountId: string): Promise<void> {
	await leaveGroups(env, accountId);
	const linked = await friendBook(env, accountId).erase();
	await Promise.all(linked.map((other) => friendBook(env, other).forget(accountId)));
}

/** Handles `/api/friends` and below. Undefined for any other path. */
export async function handleFriends(
	request: Request,
	env: FriendsEnv,
	url: URL
): Promise<Response | undefined> {
	const path = url.pathname;
	if (path !== FRIENDS_API && !path.startsWith(`${FRIENDS_API}/`)) return undefined;
	if (isKeyRequest(request)) return handleKeyFriends(request, env, url);
	const method = request.method;
	if (method !== 'GET' && !sameOriginJson(request, url)) {
		return fail(403, 'This request must come from the app.');
	}
	const auth = await getUser(request, env);
	if (!auth) return fail(401, 'Sign in first.');
	const accountId = auth.userId;

	if (path === FRIENDS_API && method === 'GET') return json(await contents(env, accountId, url));

	if (path === FRIEND_REQUESTS_API && method === 'POST') {
		if (!(await lookupsLeft(env, accountId))) {
			return fail(429, 'Too many attempts. Wait a minute, then try again.');
		}
		const username = normaliseUsername((await readBody(request))?.username);
		if (!username) return json({ ok: false, reason: 'not-found' } satisfies RequestResponse);
		return json(await sendRequest(env, accountId, auth.user.username !== null, username, url));
	}

	if ((path === FRIEND_SEAT_API || path === FRIEND_RECENT_API) && method === 'POST') {
		const body = await readBody(request);
		if ((body?.send === true || body?.block === true) && !(await lookupsLeft(env, accountId))) {
			return fail(429, 'Too many attempts. Wait a minute, then try again.');
		}
		const answer = path === FRIEND_SEAT_API ? seatFriend : recentFriend;
		return json(await answer(env, accountId, auth.user.username !== null, body));
	}

	if (path === FRIEND_ROOM_BLOCKS_API && method === 'POST') {
		const body = await readBody(request);
		if (body?.speaker !== undefined && !(await lookupsLeft(env, accountId))) {
			return fail(429, 'Too many attempts. Wait a minute, then try again.');
		}
		return json(await roomBlocks(env, accountId, body));
	}

	if (path === FRIEND_SETTINGS_API && method === 'PUT') {
		const findable = (await readBody(request))?.findable;
		if (typeof findable !== 'boolean') return fail(400, 'Bad setting.');
		await friendBook(env, accountId).setFindable(findable);
		return json(await contents(env, accountId, url));
	}

	const scripts = await handleFriendScripts(request, env, path, accountId);
	if (scripts) return scripts;

	const invites = await handleInvites(request, env, path, accountId);
	if (invites) return invites;

	const ask = await handleAsk(request, env, path, accountId);
	if (ask) return ask;

	const push = await handleInvitePush(request, env, path, accountId, auth.sessionId);
	if (push) return push;

	if (path === FRIEND_PRESENCE_API && method === 'PUT') {
		const show = (await readBody(request))?.show;
		if (typeof show !== 'boolean') return fail(400, 'Bad setting.');
		await friendBook(env, accountId).setShowsPresence(show);
		return json(await contents(env, accountId, url));
	}

	const picture = await handleFriendPicture(request, env, path, accountId);
	if (picture) return picture;

	const room = await handleFriendRoom(request, env, path, accountId);
	if (room) return room;

	const groups = await handleGroups(request, env, path, accountId);
	if (groups) return groups;

	const action = path.slice(FRIENDS_API.length + 1);
	if (method === 'POST' && isFriendAction(action) && path === friendActionApi(action)) {
		const body = await readBody(request);
		if (action === 'block' && body?.username !== undefined) {
			if (!(await lookupsLeft(env, accountId))) {
				return fail(429, 'Too many attempts. Wait a minute, then try again.');
			}
			const username = normaliseUsername(body.username);
			const named = username && (await nameStub(env, usernameKey(username)).holder());
			if (!named || named === accountId) return fail(404, 'Not found');
			await act(env, accountId, action, named);
			return json(await contents(env, accountId, url));
		}
		const other = body?.id;
		if (typeof other !== 'string') return fail(404, 'Not found');
		const mine = friendBook(env, accountId);
		// Someone from Recent players can be blocked with nothing else between you.
		if (!(await mine.knows(other)) && !(action === 'block' && (await mine.playedWith(other)))) {
			return fail(404, 'Not found');
		}
		await act(env, accountId, action, other);
		return json(await contents(env, accountId, url));
	}
	return fail(404, 'Not found');
}
