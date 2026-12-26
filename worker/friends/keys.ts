/**
 * `/api/friends/*` with an API key (Trevor, 2026-12-26: "Allow users to decide if they want it"):
 * the account's friends, requests and groups, each with a permission of its own. People are named
 * by username alone: never an account id, when they were on, their room, or who is blocked. A
 * key asks and answers under the same limits as the app.
 */
import {
	FRIENDS_API,
	FRIEND_ANSWER_API,
	FRIEND_REMOVE_API,
	FRIEND_REQUESTS_API,
	isRequestAnswer,
	type KeyedAsked,
	type KeyedFriends,
	type KeyedRequests,
	type RequestRefusal
} from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import { GROUPS_API } from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import {
	normaliseUsername,
	usernameKey
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import type { KeyScope } from '../../src/lib/core/protocol/account/account-keys.ts';
import { getRequester, readBody } from '../account/routes.ts';
import type { BookEntry } from './book.ts';
import { handleKeyGroups } from './groups.ts';
import {
	act,
	describe,
	fail,
	friendBook,
	json,
	lookupsLeft,
	sendRequest,
	type FriendsEnv
} from './routes.ts';

const REFUSED: Record<RequestRefusal, readonly [status: number, error: string]> = {
	'not-found': [404, 'Nobody has that username.'],
	self: [400, 'That’s this account’s own username.'],
	already: [409, 'You’re already friends.'],
	blocked: [409, 'This account has blocked them.'],
	'no-username': [403, 'This account needs a username first.'],
	limit: [429, 'This account has sent too many requests today.'],
	full: [409, 'This account’s friends list is full.']
};

/** The people in part of a friend book by username; someone without one can't be named. */
async function named(env: FriendsEnv, entries: BookEntry[]): Promise<Map<string, string>> {
	const people = await describe(env, entries);
	return new Map(people.flatMap(({ id, username }) => (username ? [[username, id]] : [])));
}

/** Handles `/api/friends` and below for a request with a key. */
export async function handleKeyFriends(
	request: Request,
	env: FriendsEnv,
	url: URL
): Promise<Response> {
	const path = url.pathname;
	const call = `${request.method} ${path}`;
	if (path === GROUPS_API) return handleKeyGroups(request, env, path);
	const need: KeyScope | undefined = {
		[`GET ${FRIENDS_API}`]: 'friends.friends:read' as const,
		[`POST ${FRIEND_REMOVE_API}`]: 'friends.friends:write' as const,
		[`GET ${FRIEND_REQUESTS_API}`]: 'friends.requests:read' as const,
		[`POST ${FRIEND_REQUESTS_API}`]: 'friends.requests:write' as const,
		[`POST ${FRIEND_ANSWER_API}`]: 'friends.requests:write' as const
	}[call];
	if (!need) return fail(403, 'An API key can’t do this.');
	const requester = await getRequester(request, env, need);
	if (!requester) return fail(401, 'This key isn’t valid, or can’t do this with friends.');
	const account = requester.userId;
	const book = await friendBook(env, account).contents(Date.now());

	if (request.method === 'GET') {
		if (path === FRIENDS_API) {
			return json({ friends: [...(await named(env, book.friends)).keys()] } satisfies KeyedFriends);
		}
		const [received, sent] = await Promise.all([
			named(env, book.incoming),
			named(env, book.outgoing)
		]);
		return json({
			received: [...received.keys()],
			sent: [...sent.keys()]
		} satisfies KeyedRequests);
	}

	const body = await readBody(request, 8192);
	const username = normaliseUsername(body?.username);
	if (path === FRIEND_REQUESTS_API) {
		if (!(await lookupsLeft(env, account))) {
			return fail(429, 'Too many attempts. Wait a minute, then try again.');
		}
		const asked = username
			? await sendRequest(env, account, requester.user.username !== null, username, url)
			: ({ ok: false, reason: 'not-found' } as const);
		if (!asked.ok) return fail(...REFUSED[asked.reason]);
		return json({ ok: true, outcome: asked.outcome } satisfies KeyedAsked);
	}

	const answer = path === FRIEND_REMOVE_API ? 'remove' : body?.answer;
	if (answer !== 'remove' && !isRequestAnswer(answer)) {
		return fail(400, 'answer is accept, decline or cancel.');
	}
	const among = { accept: 'incoming', decline: 'incoming', cancel: 'outgoing', remove: 'friends' };
	const people = await named(env, book[among[answer] as 'incoming' | 'outgoing' | 'friends']);
	const other = [...people].find(
		([name]) => username !== undefined && usernameKey(name) === usernameKey(username)
	)?.[1];
	if (!other) {
		return fail(404, answer === 'remove' ? 'You aren’t friends.' : 'There’s no such request.');
	}
	await act(env, account, answer, other);
	return json({ ok: true });
}
