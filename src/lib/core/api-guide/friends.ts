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
import {
	type KeyedProfile,
	profileApi,
	PROFILES_API,
	type PublishedScript
} from '#lib/core/protocol/friends/friend-scripts-protocol.ts';
import type { StorytellerRating } from '#lib/core/feedback/index.ts';
import { SITE_URL } from '#lib/core/brand.ts';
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

export const PROFILE_CALL: ApiCall = {
	id: 'profile',
	name: 'A public profile',
	method: 'GET',
	path: versioned(`${PROFILES_API}/<username>`),
	about: 'What someone’s profile page shows everyone, without their picture and words.',
	needs: 'friends.profiles:read',
	notes: [
		'<username> is the whole username. There’s no search.',
		`The page itself is ${SITE_URL}/u/<username>.`,
		'You can look up 30 a minute.'
	],
	fields: [
		{
			title: 'The answer',
			fields: rows<KeyedProfile>({
				username: { type: 'username', about: 'Their username, as they write it.' },
				icon: { type: 'text or null', about: 'Their profile icon, if they chose one.' },
				scripts: { type: 'list of scripts', about: 'The scripts they show on it.' },
				games: {
					type: 'number',
					optional: true,
					about: 'How many games they’ve finished with others.'
				},
				rating: {
					type: 'rating',
					optional: true,
					about: 'How players rate them as a Storyteller, if they show it.'
				}
			})
		},
		{
			title: 'Each script',
			fields: rows<PublishedScript>({
				name: { type: 'text', about: 'Its name.' },
				hash: { type: 'text', about: 'The end of its share link, from the # on.' },
				at: { type: 'time', about: 'When they put it there.' }
			})
		},
		{
			title: 'A rating',
			fields: rows<StorytellerRating>({
				rating: { type: 'number', about: 'The average, out of 5.' },
				players: { type: 'number', about: 'How many people rated them.' },
				games: { type: 'number', about: 'In how many games.' },
				accolades: { type: 'list of objects', about: 'Each accolade’s id, and its count.' }
			})
		}
	],
	example: {
		path: versioned(profileApi(FRIEND)),
		answer: { username: FRIEND, icon: null, scripts: [], games: 0 } satisfies KeyedProfile
	}
};
