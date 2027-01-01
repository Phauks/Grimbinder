/** The calls about scheduled games, and the groups they show in (Trevor, 2026-12-26). */
import { SITE_URL } from '#lib/core/brand.ts';
import {
	GROUPS_API,
	type KeyedGroup,
	type KeyedGroups
} from '#lib/core/protocol/groups/groups-protocol.ts';
import type { KeyedGame, KeyedGamePage, KeyedGames } from '#lib/core/schedule/schedule-api.ts';
import {
	MAX_POSTED_GAMES,
	MAX_SCHEDULE_ABOUT,
	MAX_SCHEDULE_GAMES,
	MAX_SCHEDULE_NAME,
	MAX_SCHEDULE_PLACE,
	MAX_SCHEDULE_SEATS,
	MIN_SCHEDULE_SEATS,
	PUBLIC_VISIBILITY,
	SCHEDULE_ANSWERS,
	SCHEDULE_API,
	SCHEDULE_DAYS_AHEAD,
	SCHEDULE_GROUP_API,
	SCHEDULE_LOCATIONS,
	SCHEDULE_PUBLIC_API,
	SCHEDULE_REPEATS,
	scheduleActionPath,
	schedulePath,
	type ScheduleAction,
	type ScheduleDraft
} from '#lib/core/schedule/schedule.ts';
import { PUBLIC_PLAYERS, PUBLIC_TAGS } from '#lib/core/sync/public-games.ts';
import { rows } from '#lib/core/workshop/file-guide/guide.ts';
import type { ApiCall, CallFields } from './guide.ts';
import { versioned } from './version.ts';

const GAMES = versioned(SCHEDULE_API);
const GAME = 'm4t7k9w2xa';
const GROUP = 'CAFEGAME';
const AT = 1798830000000;
const gameCall = (action: ScheduleAction) => `${GAMES}/<id>/${action}`;

const TIME = 'in milliseconds since the start of 1970';
const ID_NOTE = '<id> is the game’s ID, the last part of its page’s address.';
const CODE_NOTE = 'A group’s code comes from “Your groups”.';

const row: KeyedGame = {
	id: GAME,
	name: 'Friday night',
	games: ['last-orders'],
	at: AT,
	seats: 10,
	going: 1,
	needsHost: false,
	open: false,
	role: 'host',
	mine: true
};
const GAME_ROWS = {
	id: { type: 'game ID', about: 'Goes in the address of the calls about it.' },
	name: { type: 'text', about: 'What its poster called it.' },
	games: { type: 'list of game IDs', about: 'The games that may be played.' },
	at: { type: 'time', about: `When it starts, ${TIME}.` },
	seats: { type: 'number', about: 'How many can play.' },
	going: { type: 'number', about: 'How many are going, the host included.' },
	needsHost: { type: 'true or false', about: 'Whether it still needs a host.' },
	open: { type: 'true or false', about: 'Whether its host has opened the room.' },
	role: {
		type: 'text',
		about: 'Your part in it.',
		values: ['host', 'going', 'waiting', 'maybe', 'not']
	},
	mine: { type: 'true or false', about: 'Whether you posted it.' },
	cancelled: { type: 'true', optional: true, about: 'Its poster cancelled it.' }
} as const;
const LIST_FIELDS: readonly CallFields[] = [
	{
		title: 'The answer',
		fields: rows<KeyedGames>({ games: { type: 'list of games', about: 'Soonest first.' } })
	},
	{ title: 'Each game', fields: rows<KeyedGame>(GAME_ROWS) }
];
const listAnswer: KeyedGames = { games: [row] };

const DONE: CallFields = {
	title: 'The answer',
	fields: [
		{ name: 'ok', type: 'true', required: true, about: 'It’s done.' },
		{ name: 'id', type: 'game ID', required: true, about: 'The game.' }
	]
};
const done = { ok: true, id: GAME };

export const YOUR_GAMES_CALL: ApiCall = {
	id: 'your-games',
	name: 'Your games',
	method: 'GET',
	path: GAMES,
	about: 'The games you posted and those you’re going to.',
	needs: 'scheduled:read',
	notes: ['A key with only Games you post, or only Going, gets only those.'],
	fields: LIST_FIELDS,
	example: { path: GAMES, answer: listAnswer }
};

export const PUBLIC_SCHEDULE_CALL: ApiCall = {
	id: 'scheduled-public',
	name: 'Public games',
	method: 'GET',
	path: versioned(SCHEDULE_PUBLIC_API),
	about: 'The scheduled games that everyone can see. It names nobody.',
	needs: 'none',
	also: [{ scope: 'scheduled:read', adds: 'your part in each game' }],
	notes: [
		'Without a key, role is always not and mine is always false.',
		`A game’s page is ${SITE_URL}/scheduled/<id>, where people join.`
	],
	fields: LIST_FIELDS,
	example: { path: versioned(SCHEDULE_PUBLIC_API), answer: listAnswer }
};

export const GROUP_SCHEDULE_CALL: ApiCall = {
	id: 'scheduled-group',
	name: 'A group’s games',
	method: 'POST',
	path: versioned(SCHEDULE_GROUP_API),
	about: 'The games scheduled in a group you’re in.',
	needs: 'scheduled:read',
	notes: ['It’s a POST so that the group’s code stays out of the address.'],
	fields: [
		{
			title: 'What to send',
			fields: [{ name: 'code', type: 'group code', required: true, about: CODE_NOTE }]
		},
		...LIST_FIELDS
	],
	example: { path: versioned(SCHEDULE_GROUP_API), body: { code: GROUP }, answer: listAnswer }
};

export const SCHEDULED_CALL: ApiCall = {
	id: 'scheduled-game',
	name: 'One game',
	method: 'GET',
	path: `${GAMES}/<id>`,
	about: 'One game, with who’s going.',
	needs: 'scheduled:read',
	also: [{ scope: 'scheduled.posted:write', adds: 'the codes of the groups your game shows in' }],
	notes: [
		ID_NOTE,
		'This names other people. Show them with the game, and don’t keep them after it.'
	],
	fields: [
		{
			title: 'The answer',
			fields: rows<KeyedGamePage>({
				...GAME_ROWS,
				about: { type: 'text', about: 'What its poster wrote about it.' },
				tags: { type: 'list of text', about: 'Its tags.', values: PUBLIC_TAGS },
				players: { type: 'text', about: 'Who it’s for.', values: PUBLIC_PLAYERS },
				repeats: { type: 'text', about: 'How often it’s played.', values: SCHEDULE_REPEATS },
				location: {
					type: 'text',
					about: 'Online or in person.',
					values: SCHEDULE_LOCATIONS
				},
				place: {
					type: 'text',
					about: 'Where, in person. Empty online, or if you aren’t shown it.'
				},
				public: { type: 'true or false', about: 'Whether everyone can see it.' },
				groups: { type: 'list of groups', about: 'The name of each group it shows in.' },
				host: { type: 'text or null', about: 'The host’s username.' },
				postedBy: { type: 'text or null', about: 'The username of whoever posted it.' },
				people: {
					type: 'list of text',
					about: 'The usernames of the people going. Empty if you aren’t shown them.'
				},
				maybe: { type: 'list of text', about: 'Those who might come. Empty as above.' },
				waiting: { type: 'list of text', about: 'Those waiting for a seat, first in line first.' },
				waitingPlace: { type: 'number', optional: true, about: 'Your place in that line.' }
			})
		}
	],
	example: {
		path: versioned(schedulePath(GAME)),
		answer: {
			...row,
			about: 'A relaxed game.',
			tags: ['teaching'],
			players: 'everyone',
			repeats: 'week',
			location: 'online',
			place: '',
			public: false,
			groups: [{ name: 'Café regulars' }],
			host: 'nightowl',
			postedBy: 'nightowl',
			people: ['nightowl'],
			maybe: [],
			waiting: []
		} satisfies KeyedGamePage
	}
};

const draft: ScheduleDraft = {
	name: row.name,
	games: row.games,
	host: 'me',
	about: 'A relaxed game.',
	tags: ['teaching'],
	players: 'everyone',
	at: AT,
	repeats: 'week',
	seats: row.seats,
	location: 'online',
	place: '',
	visibility: [GROUP]
};
const DRAFT_FIELDS: readonly CallFields[] = [
	{
		title: 'What to send',
		fields: [{ name: 'draft', type: 'game', required: true, about: 'The game, as below.' }]
	},
	{
		title: 'The game',
		fields: rows<ScheduleDraft>({
			name: { type: 'text', about: `Up to ${MAX_SCHEDULE_NAME} characters.` },
			games: {
				type: 'list of game IDs',
				about: `The games that may be played, up to ${MAX_SCHEDULE_GAMES}.`
			},
			host: {
				type: 'text',
				about: 'Whether you host, or someone is still needed.',
				values: ['me', 'needed']
			},
			about: {
				type: 'text',
				about: `Up to ${MAX_SCHEDULE_ABOUT} characters. It can be empty.`
			},
			tags: { type: 'list of text', about: 'Its tags. It can be empty.', values: PUBLIC_TAGS },
			players: { type: 'text', about: 'Who it’s for.', values: PUBLIC_PLAYERS },
			at: {
				type: 'time',
				about: `When it starts, ${TIME}. Up to ${SCHEDULE_DAYS_AHEAD} days ahead.`
			},
			repeats: { type: 'text', about: 'How often it’s played.', values: SCHEDULE_REPEATS },
			seats: {
				type: 'number',
				about: `How many can play, ${MIN_SCHEDULE_SEATS} to ${MAX_SCHEDULE_SEATS}.`
			},
			location: { type: 'text', about: 'Online or in person.', values: SCHEDULE_LOCATIONS },
			place: {
				type: 'text',
				about: `Where, in person, up to ${MAX_SCHEDULE_PLACE} characters. Empty online.`
			},
			visibility: {
				type: 'list of text',
				about: `Who sees it: ${PUBLIC_VISIBILITY} for everyone, and group codes. Empty for its link alone.`
			},
			zone: {
				type: 'time zone',
				optional: true,
				about: 'Such as Europe/Berlin. A preview of its link gives the start in it.'
			}
		})
	}
];

export const SCHEDULE_CALL: ApiCall = {
	id: 'schedule-game',
	name: 'Schedule a game',
	method: 'POST',
	path: GAMES,
	about: 'Posts a game for people to join.',
	needs: 'scheduled.posted:write',
	notes: [
		CODE_NOTE,
		`An account can have ${MAX_POSTED_GAMES} games posted at once.`,
		'Only an account that’s 18 or over can post a public game.'
	],
	fields: [...DRAFT_FIELDS, DONE],
	example: { path: GAMES, body: { draft }, answer: done }
};

export const CHANGE_GAME_CALL: ApiCall = {
	id: 'change-game',
	name: 'Change a game',
	method: 'POST',
	path: gameCall('edit'),
	about: 'Changes a game you posted.',
	needs: 'scheduled.posted:write',
	notes: [ID_NOTE, 'Send the whole game again, not only what changed.'],
	fields: [...DRAFT_FIELDS, DONE],
	example: {
		path: versioned(scheduleActionPath(GAME, 'edit')),
		body: { draft: { ...draft, seats: 12 } },
		answer: done
	}
};

export const CANCEL_GAME_CALL: ApiCall = {
	id: 'cancel-game',
	name: 'Cancel a game',
	method: 'POST',
	path: gameCall('cancel'),
	about: 'Cancels a game you posted, and tells the people going.',
	needs: 'scheduled.posted:write',
	notes: [ID_NOTE],
	fields: [DONE],
	example: { path: versioned(scheduleActionPath(GAME, 'cancel')), body: {}, answer: done }
};

export const GOING_CALL: ApiCall = {
	id: 'going',
	name: 'Say you’re going',
	method: 'POST',
	path: gameCall('going'),
	about: 'Takes a seat in a game, or gives it up.',
	needs: 'scheduled.going:write',
	notes: [ID_NOTE, 'Only an account that’s 18 or over can go to a public game.'],
	fields: [
		{
			title: 'What to send',
			fields: [
				{ name: 'going', type: 'true or false', required: true, about: 'Whether you’re going.' },
				{
					name: 'wait',
					type: 'true',
					required: false,
					about: 'Joins the waiting list if every seat is taken.'
				}
			]
		},
		DONE
	],
	example: {
		path: versioned(scheduleActionPath(GAME, 'going')),
		body: { going: true },
		answer: done
	}
};

export const ANSWER_GAME_CALL: ApiCall = {
	id: 'scheduled-answer',
	name: 'Say maybe or no',
	method: 'POST',
	path: gameCall('answer'),
	about: 'Says you might come to a game, or can’t. It gives up your seat if you had one.',
	needs: 'scheduled.going:write',
	notes: [
		ID_NOTE,
		'A game’s host can’t answer.',
		'To take an answer back, call “Say you’re going” with going false.',
		'Only an account that’s 18 or over can say maybe to a public game.'
	],
	fields: [
		{
			title: 'What to send',
			fields: [
				{
					name: 'answer',
					type: 'text',
					required: true,
					about: 'declined is Can’t go in the app.',
					values: SCHEDULE_ANSWERS
				}
			]
		},
		DONE
	],
	example: {
		path: versioned(scheduleActionPath(GAME, 'answer')),
		body: { answer: 'maybe' },
		answer: done
	}
};

export const GROUPS_CALL: ApiCall = {
	id: 'your-groups',
	name: 'Your groups',
	method: 'GET',
	path: versioned(GROUPS_API),
	about: 'The groups you’re in, with the codes that scheduling a game asks for.',
	needs: 'friends.groups:read',
	notes: ['Anyone with a group’s code can ask to join it, so don’t post codes in public.'],
	fields: [
		{
			title: 'The answer',
			fields: rows<KeyedGroups>({ groups: { type: 'list of groups', about: 'Oldest first.' } })
		},
		{
			title: 'Each group',
			fields: rows<KeyedGroup>({
				code: { type: 'group code', about: 'Its code.' },
				name: { type: 'text', about: 'Its name.' },
				owner: { type: 'true or false', about: 'Whether you own it.' },
				members: { type: 'number', about: 'How many people are in it.' }
			})
		}
	],
	example: {
		path: versioned(GROUPS_API),
		answer: {
			groups: [{ code: GROUP, name: 'Café regulars', owner: true, members: 1 }]
		} satisfies KeyedGroups
	}
};
