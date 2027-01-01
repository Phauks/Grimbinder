/** The calls that need no key, and the one any key may make. */
import { SITE_URL } from '#lib/core/brand.ts';
import {
	KEY_SELF_API,
	type AccountKey,
	type KeySelfResponse
} from '#lib/core/protocol/account/account-keys.ts';
import {
	OPEN_GAMES_API,
	type FeedEvent,
	type FeedProperty,
	type OpenGamesFeed
} from '#lib/core/sync/open-games-feed.ts';
import { rows } from '#lib/core/workshop/file-guide/guide.ts';
import {
	NEWS_API,
	newsFilePath,
	type NewsList,
	type NewsPost,
	type NewsVideo
} from '#lib/core/news/news.ts';
import type { ApiCall } from './guide.ts';
import { versioned } from './version.ts';

const AT = 1798243200000;
const GAME_URL = `${SITE_URL}/public-games/482913`;

const FEED_PROPERTIES: Record<FeedProperty['propertyID'], { type: string; about: string }> = {
	script: { type: 'text', about: 'The script’s name. Left out when none is chosen yet.' },
	talk: { type: 'text', about: 'How people talk: video or voice.' },
	spectators: { type: 'true or false', about: 'Whether people can watch without playing.' },
	begun: { type: 'true or false', about: 'Whether the game has started.' }
};

const openGamesAnswer: OpenGamesFeed = {
	'@context': 'https://schema.org',
	'@type': 'ItemList',
	name: 'Open public games',
	dateModified: '2026-12-26T19:00:00.000Z',
	numberOfItems: 1,
	itemListElement: [
		{
			'@type': 'Event',
			name: 'Friday night, new players welcome',
			description: 'A relaxed game. We explain as we go.',
			url: GAME_URL,
			startDate: '2026-12-26T20:00:00.000Z',
			eventStatus: 'https://schema.org/EventScheduled',
			eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
			location: { '@type': 'VirtualLocation', url: GAME_URL },
			inLanguage: 'en',
			maximumAttendeeCapacity: 8,
			remainingAttendeeCapacity: 3,
			isAccessibleForFree: true,
			organizer: { '@type': 'Person', name: 'nightowl', url: `${SITE_URL}/u/nightowl` },
			about: { '@type': 'Game', name: 'Last Orders' },
			keywords: ['New players welcome'],
			additionalProperty: [
				{ '@type': 'PropertyValue', propertyID: 'script', value: 'Friday Mix' },
				{ '@type': 'PropertyValue', propertyID: 'talk', value: 'video' },
				{ '@type': 'PropertyValue', propertyID: 'spectators', value: true },
				{ '@type': 'PropertyValue', propertyID: 'begun', value: false }
			]
		}
	]
};

export const OPEN_GAMES_CALL: ApiCall = {
	id: 'open-games',
	name: 'Open public games',
	method: 'GET',
	path: versioned(OPEN_GAMES_API),
	about:
		'Every public game listed right now, for calendars, bots and other sites. It never names anyone but the host.',
	needs: 'none',
	notes: [
		'Each game is a schema.org Event, a format many tools already read.',
		'The list is up to a minute old, so there’s no use asking more often than that.'
	],
	fields: [
		{
			title: 'The answer',
			fields: rows<OpenGamesFeed>({
				'@context': { type: 'text', about: 'Always https://schema.org.' },
				'@type': { type: 'text', about: 'Always ItemList.' },
				name: { type: 'text', about: 'What the list is called.' },
				dateModified: { type: 'date and time', about: 'When the list was made, in UTC.' },
				numberOfItems: { type: 'number', about: 'How many games there are.' },
				itemListElement: { type: 'list of games', about: 'The games.' }
			})
		},
		{
			title: 'Each game',
			fields: rows<FeedEvent>({
				'@type': { type: 'text', about: 'Always Event.' },
				name: { type: 'text', about: 'What the host called the game.' },
				description: { type: 'text', optional: true, about: 'What the host wrote about it.' },
				url: { type: 'https link', about: 'The game’s page, where people join.' },
				startDate: {
					type: 'date and time',
					optional: true,
					about: 'When it starts, in UTC. Left out when it starts as soon as its seats fill.'
				},
				eventStatus: { type: 'https link', about: 'Always EventScheduled.' },
				eventAttendanceMode: { type: 'https link', about: 'Always OnlineEventAttendanceMode.' },
				location: { type: 'place', about: 'The game’s page again, as schema.org asks for it.' },
				inLanguage: { type: 'text', about: 'The language it’s played in, such as en or de.' },
				maximumAttendeeCapacity: { type: 'number', about: 'How many seats it has.' },
				remainingAttendeeCapacity: {
					type: 'number',
					about: 'How many seats are free. 0 once the game has started.'
				},
				isAccessibleForFree: { type: 'true', about: 'Every game is free to join.' },
				organizer: {
					type: 'person',
					optional: true,
					about: 'The host’s username and profile page. Left out when they have no username.'
				},
				about: { type: 'game', about: 'The name of the game being played.' },
				keywords: { type: 'list of text', about: 'The game’s tags, in English.' },
				additionalProperty: { type: 'list of facts', about: 'The facts below.' }
			})
		},
		{
			title: 'Each game’s other facts',
			about: 'Each one has its name in propertyID and its answer in value.',
			fields: Object.entries(FEED_PROPERTIES).map(([name, fact]) => ({
				name,
				required: name !== 'script',
				...fact
			}))
		}
	],
	example: { path: versioned(OPEN_GAMES_API), answer: openGamesAnswer }
};

const NEWS_PICTURE = '0123456789abcdef0123456789abcdef.jpg';

export const NEWS_CALL: ApiCall = {
	id: 'news',
	name: 'News',
	method: 'GET',
	path: versioned(NEWS_API),
	about: 'The posts on the News page, newest first.',
	needs: 'none',
	notes: [
		`A post’s page is ${SITE_URL}/news/<id>.`,
		'The list is up to a minute old, so there’s no use asking more often than that.'
	],
	fields: [
		{
			title: 'The answer',
			fields: rows<NewsList>({ posts: { type: 'list of posts', about: 'Newest first.' } })
		},
		{
			title: 'Each post',
			fields: rows<NewsPost>({
				id: { type: 'text', about: 'The last part of its page’s address.' },
				at: {
					type: 'time',
					about: 'When it was posted, in milliseconds since the start of 1970.'
				},
				title: { type: 'text', about: 'Its title.' },
				text: { type: 'text', about: 'Its words, with an empty line between paragraphs.' },
				video: { type: 'video', optional: true, about: 'Its video, as below.' },
				picture: {
					type: 'file name',
					optional: true,
					about: 'Its picture, or a still from its video. “A file from News” gives it.'
				}
			})
		},
		{
			title: 'A video',
			fields: rows<NewsVideo>({
				file: { type: 'file name', about: 'The video, an MP4.' },
				seconds: { type: 'number', about: 'How long it is.' },
				small: {
					type: 'file name',
					optional: true,
					about: 'A smaller copy, for slow connections.'
				},
				captions: { type: 'file name', optional: true, about: 'Its captions, as WebVTT.' }
			})
		}
	],
	example: {
		path: versioned(NEWS_API),
		answer: {
			posts: [
				{
					id: 'version-1-is-out',
					title: 'Version 1 is out',
					text: 'Thank you to everyone who tested it.',
					picture: NEWS_PICTURE,
					at: AT
				}
			]
		} satisfies NewsList
	}
};

export const NEWS_FILE_CALL: ApiCall = {
	id: 'news-file',
	name: 'A file from News',
	method: 'GET',
	path: versioned(newsFilePath('<file>')),
	about: 'A post’s picture, video or captions.',
	needs: 'none',
	notes: [
		'<file> is a file name from “News”.',
		'The answer is the file itself, not JSON. You can ask for part of it with a Range header.'
	],
	fields: [],
	example: { path: versioned(newsFilePath(NEWS_PICTURE)) }
};

const keyAnswer: KeySelfResponse = {
	account: { id: 'amber-lantern-quiet-harbor-fox', username: 'nightowl' },
	key: {
		id: 'Qm3xT9aLw2Zk',
		name: 'Publishing script',
		scopes: ['workshop.versions:write', 'library:read'],
		items: null,
		createdAt: 1798243200000,
		startsAt: null,
		expiresAt: 1806019200000,
		addresses: null,
		lastUsedAt: 1798268400000
	}
};

export const KEY_CALL: ApiCall = {
	id: 'key',
	name: 'Check a key',
	method: 'GET',
	path: versioned(KEY_SELF_API),
	about: 'The account a key is on, and the key’s own settings. Call it first to see that it works.',
	needs: 'key',
	notes: ['The account’s email address and its other keys are never in the answer.'],
	fields: [
		{
			title: 'account',
			fields: rows<KeySelfResponse['account']>({
				id: { type: 'text', about: 'The account’s ID, which never changes. It isn’t a secret.' },
				username: { type: 'text or null', about: 'Its username, or null when it has none.' }
			})
		},
		{
			title: 'key',
			about: 'Times are in milliseconds since the start of 1970, in UTC.',
			fields: rows<AccountKey>({
				id: { type: 'text', about: 'The third part of the key. The API keys page shows it too.' },
				name: { type: 'text', about: 'What you called the key.' },
				scopes: { type: 'list of text', about: 'What the key may do.' },
				items: {
					type: 'list of item IDs or null',
					about: 'The only Workshop items it reaches, or null for all of yours.'
				},
				createdAt: { type: 'time', about: 'When it was made.' },
				startsAt: { type: 'time or null', about: 'When it starts working, or null for at once.' },
				expiresAt: { type: 'time or null', about: 'When it stops working, or null for never.' },
				addresses: {
					type: 'list of text or null',
					about: 'The only network addresses it works from, or null for any.'
				},
				lastUsedAt: { type: 'time or null', about: 'When it was last used, to the hour.' }
			})
		}
	],
	example: { path: versioned(KEY_SELF_API), answer: keyAnswer }
};
