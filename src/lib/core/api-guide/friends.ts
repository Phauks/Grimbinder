/** The calls about friends and friend requests, all by username (Trevor, 2026-12-26). */
import {
	FRIENDS_API,
	FRIEND_ANSWER_API,
	FRIEND_REMOVE_API,
	FRIEND_REQUESTS_API,
	REQUESTS_PER_DAY,
	type KeyedAnswer,
	type KeyedAsked,
	type KeyedFriends,
	type KeyedRequests
} from '#lib/core/protocol/friends/friends-protocol.ts';
import { rows } from '#lib/core/workshop/file-guide/guide.ts';
import type { ApiCall, CallFields } from './guide.ts';
import { versioned } from './version.ts';

const FRIEND = 'RiverM';

const DONE: CallFields = {
	title: 'The answer',
	fields: [{ name: 'ok', type: 'true', required: true, about: 'It’s done.' }]
};
const USERNAME = { type: 'username', about: 'Their whole username.' } as const;

export const FRIENDS_CALL: ApiCall = {
	id: 'friends',
	name: 'Your friends',
	method: 'GET',
	path: versioned(FRIENDS_API),
	about: 'Your friends’ usernames.',
	needs: 'friends.friends:read',
	notes: ['It never says when they were last on, or which room they’re in.'],
	fields: [
		{
			title: 'The answer',
			fields: rows<KeyedFriends>({
				friends: { type: 'list of usernames', about: 'Newest friend first.' }
			})
		}
	],
	example: {
		path: versioned(FRIENDS_API),
		answer: { friends: [FRIEND] } satisfies KeyedFriends
	}
};

export const REMOVE_CALL: ApiCall = {
	id: 'remove-friend',
	name: 'Remove a friend',
	method: 'POST',
	path: versioned(FRIEND_REMOVE_API),
	about: 'Ends a friendship, for both of you.',
	needs: 'friends.friends:write',
	notes: ['If you share a Pro plan with them, that ends too.'],
	fields: [
		{ title: 'What to send', fields: rows<{ username: string }>({ username: USERNAME }) },
		DONE
	],
	example: {
		path: versioned(FRIEND_REMOVE_API),
		body: { username: FRIEND },
		answer: { ok: true }
	}
};

export const REQUESTS_CALL: ApiCall = {
	id: 'friend-requests',
	name: 'Friend requests',
	method: 'GET',
	path: versioned(FRIEND_REQUESTS_API),
	about: 'The friend requests still waiting for an answer.',
	needs: 'friends.requests:read',
	notes: [],
	fields: [
		{
			title: 'The answer',
			fields: rows<KeyedRequests>({
				received: { type: 'list of usernames', about: 'People who asked you.' },
				sent: { type: 'list of usernames', about: 'People you asked.' }
			})
		}
	],
	example: {
		path: versioned(FRIEND_REQUESTS_API),
		answer: { received: [FRIEND], sent: [] } satisfies KeyedRequests
	}
};

export const ASK_CALL: ApiCall = {
	id: 'ask-friend',
	name: 'Ask someone',
	method: 'POST',
	path: versioned(FRIEND_REQUESTS_API),
	about: 'Sends a friend request.',
	needs: 'friends.requests:write',
	notes: [
		`An account can ask ${REQUESTS_PER_DAY} people a day, in the app and with keys together.`,
		'Someone who can’t be found by username gives the same 404 as a username nobody has.'
	],
	fields: [
		{ title: 'What to send', fields: rows<{ username: string }>({ username: USERNAME }) },
		{
			title: 'The answer',
			fields: rows<KeyedAsked>({
				ok: { type: 'true', about: 'It’s done.' },
				outcome: { type: 'text', about: 'sent, or friends if they had already asked you.' }
			})
		}
	],
	example: {
		path: versioned(FRIEND_REQUESTS_API),
		body: { username: FRIEND },
		answer: { ok: true, outcome: 'sent' } satisfies KeyedAsked
	}
};

export const ANSWER_CALL: ApiCall = {
	id: 'answer-request',
	name: 'Answer a request',
	method: 'POST',
	path: versioned(FRIEND_ANSWER_API),
	about: 'Accepts or declines a request you were sent, or cancels one you sent.',
	needs: 'friends.requests:write',
	notes: ['Nobody is told that you declined.'],
	fields: [
		{
			title: 'What to send',
			fields: rows<KeyedAnswer>({
				username: USERNAME,
				answer: { type: 'text', about: 'accept, decline or cancel.' }
			})
		},
		DONE
	],
	example: {
		path: versioned(FRIEND_ANSWER_API),
		body: { username: FRIEND, answer: 'accept' } satisfies KeyedAnswer,
		answer: { ok: true }
	}
};
