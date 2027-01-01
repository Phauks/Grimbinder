/** The calls that publish to the Workshop and look after what is there. */
import { MOTION_FORMAT, MOTION_KIND } from '#lib/core/frames/motion-file.ts';
import {
	type FavouriteResult,
	fitsAnyGame,
	itemPath,
	MAX_ABOUT,
	MAX_FILE,
	MAX_ITEMS_PER_AUTHOR,
	MAX_NAME,
	MAX_NEEDS,
	MAX_NOTES,
	MAX_TAGS,
	tagsOf,
	WORKSHOP_KINDS,
	WORKSHOP_LIST_API,
	WORKSHOP_MINE_API,
	WORKSHOP_PUBLISH_API,
	type WorkshopDownload,
	type WorkshopItem,
	type WorkshopList,
	type WorkshopMine,
	type WorkshopPage,
	type WorkshopPublishRequest,
	type WorkshopPublishResult,
	type WorkshopVersion
} from '#lib/core/workshop/workshop.ts';
import { rows } from '#lib/core/workshop/file-guide/guide.ts';
import {
	WORKSHOP_NUMBERS_API,
	type ItemNumbers,
	type WorkshopNumbers
} from '#lib/core/workshop/workshop-numbers.ts';
import { AI_ADDED, AI_PARTS, type AiPart } from '#lib/core/workshop/workshop-ai.ts';
import { MAX_CREDITED_PARTS } from '#lib/core/workshop/item-credits.ts';
import {
	MAX_PICTURE_BYTES,
	MAX_PICTURES,
	picturePath
} from '#lib/core/workshop/workshop-pictures.ts';
import {
	WORKSHOP_ACCESS,
	type ShareChange,
	type ShareResult
} from '#lib/core/workshop/workshop-share.ts';
import {
	FIRST_VERSION,
	nextVersion,
	VERSION_UPDATES
} from '#lib/core/workshop/workshop-version.ts';
import type { ApiCall, CallFields } from './guide.ts';
import { versioned } from './version.ts';

const ITEM = 'k3v9x2m7qa';
const ITEMS = versioned(WORKSHOP_LIST_API);
const file = {
	kind: MOTION_KIND,
	format: MOTION_FORMAT,
	id: 'slow-turn',
	name: 'Slow turn',
	motion: { move: 'turn', seconds: 60, reverse: true, glow: 0.4 }
};
/** `workshopChecksum(file)`, which the test compares it with. */
const checksum = 'sha256-2cbd1d62cbac01dc2261edd1457034fe6067f102351a5a058c42f76b17c445e8';
const NEXT = nextVersion(FIRST_VERSION, 'storyteller');

/** The path of what one call does to an item, as the page writes it. */
const itemCall = (action: 'release' | 'share' | 'ai' | 'favourite') => `${ITEMS}/<id>/${action}`;
const ITEM_NOTE = '<id> is the item’s ID, the last part of its Workshop page’s address.';
const VERSION = 'as one whole number: 2.4.1 is 2004001';
const VERSION_NOTE = `A version is written ${VERSION}. Times are in milliseconds since the start of 1970.`;
const AI_VALUES = [...AI_PARTS, AI_ADDED];
const AI_ABOUT = `What AI helped make, or an empty list. ${AI_ADDED} alone means it only added the item to the app.`;
const DONE: CallFields = {
	title: 'The answer',
	fields: [{ name: 'ok', type: 'true', required: true, about: 'It’s done.' }]
};

const item: WorkshopItem = {
	id: ITEM,
	kind: MOTION_KIND,
	name: 'Slow turn',
	about: 'A laurel that turns once a minute.',
	tags: [],
	ai: { parts: [] },
	author: 'nightowl',
	version: FIRST_VERSION,
	published: 1798243200000,
	updated: 1798243200000,
	downloads: 12,
	favourites: 3,
	access: 'everyone',
	needs: []
};

const ITEM_FIELDS: CallFields = {
	title: 'Each item',
	fields: rows<WorkshopItem>({
		id: { type: 'item ID', about: 'Goes in the address of the calls about it.' },
		kind: { type: 'text', about: 'What it is.', values: WORKSHOP_KINDS },
		name: { type: 'text', about: 'Its name.' },
		about: { type: 'text', about: 'Its description.' },
		game: { type: 'game ID', optional: true, about: 'The game it’s for.' },
		players: { type: 'min and max', optional: true, about: 'How many players it suits.' },
		tags: { type: 'list of text', about: 'Its tags.' },
		ai: { type: 'object', optional: true, about: 'What AI helped make, in parts.' },
		languages: { type: 'object', optional: true, about: 'The languages it’s in.' },
		author: { type: 'text', about: 'Its author’s username when they last published it.' },
		version: { type: 'version', about: 'The newest version that’s out for everyone.' },
		published: { type: 'time', about: 'When it was first published.' },
		updated: { type: 'time', about: 'When it last got a new version.' },
		downloads: { type: 'number', about: 'How many times it was downloaded.' },
		favourites: { type: 'number', about: 'How many people have it as a favourite.' },
		lately: {
			type: 'object',
			optional: true,
			about:
				'The downloads and favourites it gained in the last week, if any. Only in “All Workshop items”.'
		},
		access: { type: 'text', about: 'Who sees it.', values: WORKSHOP_ACCESS },
		needs: { type: 'list of item IDs', about: 'The items that download with it.' },
		logo: {
			type: 'picture hash',
			optional: true,
			about: 'Its logo, which “An item’s picture” gives.'
		},
		pictures: { type: 'list of picture hashes', optional: true, about: 'Its other pictures.' },
		credits: {
			type: 'list of objects',
			optional: true,
			about: 'Who made it and each of its parts. Left out of “All Workshop items”.'
		},
		type: { type: 'text', optional: true, about: 'A character’s type.' },
		count: { type: 'number', optional: true, about: 'How many things a set or pack holds.' },
		byApp: {
			type: 'true',
			optional: true,
			about: 'The app runs this game, so it has no Storyteller.'
		},
		picked: {
			type: 'time',
			optional: true,
			about: 'When it was picked for the top of Discover.'
		}
	})
};

const mineAnswer: WorkshopMine = {
	published: [item],
	shared: [],
	given: [],
	favourites: [],
	teams: [],
	invitations: [],
	betas: { [ITEM]: NEXT },
	collaborators: {},
	credited: {}
};

const HASH = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';

export const LIST_CALL: ApiCall = {
	id: 'all-items',
	name: 'All Workshop items',
	method: 'GET',
	path: ITEMS,
	about: 'Everything in the Workshop that everyone can see, most downloaded first.',
	needs: 'none',
	notes: ['It’s one long list, so keep a copy rather than asking for each search.', VERSION_NOTE],
	fields: [
		{
			title: 'The answer',
			fields: rows<WorkshopList>({ items: { type: 'list of items', about: 'The items.' } })
		},
		ITEM_FIELDS
	],
	example: { path: ITEMS, answer: { items: [item] } satisfies WorkshopList }
};

const pageAnswer: WorkshopPage = {
	item,
	versions: [
		{ version: FIRST_VERSION, at: 1798243200000, notes: '', kept: true, by: 'nightowl', checksum }
	],
	needs: [],
	favourite: false,
	people: [],
	credited: [],
	tester: false,
	reviews: { count: 0, recommended: 0, list: [] },
	issues: { open: 0, list: [] },
	hidden: false
};

export const ITEM_CALL: ApiCall = {
	id: 'item',
	name: 'An item’s page',
	method: 'GET',
	path: `${ITEMS}/<id>`,
	about: 'One item with its versions, what it needs, its reviews and its issues.',
	needs: 'none',
	also: [
		{ scope: 'workshop.pages:read', adds: 'your own items that not everyone can see' },
		{ scope: 'workshop.versions:read', adds: 'their betas' }
	],
	notes: [ITEM_NOTE, VERSION_NOTE],
	fields: [
		{
			title: 'The answer',
			fields: rows<WorkshopPage>({
				item: { type: 'item', about: 'The item, as below.' },
				versions: { type: 'list of versions', about: 'Its versions, newest first.' },
				needs: { type: 'list of items', about: 'The items that download with it.' },
				favourite: {
					type: 'true or false',
					about: 'Whether it’s one of your favourites, if the key may read those.'
				},
				role: {
					type: 'text',
					optional: true,
					about: 'What you are to it, if you work on it.',
					values: ['owner', 'member', 'collaborator']
				},
				people: { type: 'list', about: 'Who works on it with its author.' },
				together: {
					type: 'true',
					optional: true,
					about: 'You can edit its draft with others, in the app.'
				},
				credited: { type: 'list', about: 'The usernames of credited people who accepted.' },
				creditsYou: { type: 'true', optional: true, about: 'It credits you, and you accepted.' },
				tester: { type: 'true or false', about: 'Whether you get its betas.' },
				takesCode: { type: 'true', optional: true, about: 'It has a beta code.' },
				betaCode: { type: 'object', optional: true, about: 'Its beta code, if you manage it.' },
				reviews: {
					type: 'object',
					about: 'count, how many of them recommended it, and the newest in list.'
				},
				issues: { type: 'object', about: 'How many are open, and all of them in list.' },
				hidden: { type: 'true or false', about: 'Whether an admin hid it after a report.' }
			})
		},
		{
			title: 'Each version',
			fields: rows<WorkshopVersion>({
				version: { type: 'version', about: 'Its number.' },
				at: { type: 'time', about: 'When it was published.' },
				notes: { type: 'text', about: 'What changed in it.' },
				kept: { type: 'true or false', about: 'Whether its file can still be downloaded.' },
				beta: { type: 'true', optional: true, about: 'Only beta testers have it.' },
				by: { type: 'text', optional: true, about: 'Who published it.' },
				checksum: { type: 'text', optional: true, about: 'The checksum of its file.' }
			})
		},
		ITEM_FIELDS
	],
	example: { path: versioned(itemPath(ITEM)), answer: pageAnswer }
};

export const FILE_CALL: ApiCall = {
	id: 'item-file',
	name: 'An item’s file',
	method: 'GET',
	path: `${ITEMS}/<id>/file`,
	orAt: `${ITEMS}/<id>/versions/<version>/file`,
	about: 'The item itself, as the File guide describes its kind. It doesn’t count as a download.',
	needs: 'none',
	also: [
		{
			scope: 'workshop.versions:read',
			adds: 'your own items that not everyone can see, and their betas'
		}
	],
	notes: [
		ITEM_NOTE,
		'The first address gives the newest version. The second gives the one you name, while its file is kept.',
		VERSION_NOTE
	],
	fields: [
		{
			title: 'The answer',
			fields: rows<WorkshopDownload>({
				id: { type: 'item ID', about: 'The item.' },
				version: { type: 'version', about: 'Which version this is.' },
				file: { type: 'the file', about: 'The item itself.' },
				tests: { type: 'tests file', optional: true, about: 'Its tests, if it has any.' },
				languages: { type: 'object', optional: true, about: 'Its words in other languages.' },
				credits: {
					type: 'list of objects',
					optional: true,
					about: 'Who made it and each of its parts.'
				},
				limited: { type: 'true', optional: true, about: 'Not everyone can get this one.' },
				checksum: {
					type: 'text',
					about: 'Shows that everything arrived whole. The script below works it out.'
				}
			})
		}
	],
	example: {
		path: versioned(itemPath(ITEM, 'file')),
		answer: { id: ITEM, version: FIRST_VERSION, file, checksum } satisfies WorkshopDownload
	},
	fileGuide: true,
	checksum: true
};

export const PICTURE_CALL: ApiCall = {
	id: 'item-picture',
	name: 'An item’s picture',
	method: 'GET',
	path: `${ITEMS}/<id>/picture/<hash>`,
	about: 'An item’s logo, or one of its other pictures.',
	needs: 'none',
	also: [{ scope: 'workshop.pages:read', adds: 'your own items that not everyone can see' }],
	notes: [
		ITEM_NOTE,
		'<hash> is in the item’s logo or pictures.',
		'The answer is the picture itself, not JSON.'
	],
	fields: [],
	example: { path: versioned(picturePath(ITEM, HASH)) }
};

export const MINE_CALL: ApiCall = {
	id: 'your-items',
	name: 'Your items',
	method: 'GET',
	path: versioned(WORKSHOP_MINE_API),
	about: 'Everything you’ve published, hidden items too, and what you work on with other people.',
	needs: 'workshop.items:read',
	notes: ['A key limited to some items gets only those.', VERSION_NOTE],
	also: [{ scope: 'workshop.favourites:read', adds: 'your favourites' }],
	fields: [
		{
			title: 'The answer',
			fields: rows<WorkshopMine>({
				published: { type: 'list of items', about: 'What you published.' },
				shared: { type: 'list of items', about: 'Other people’s items that you work on.' },
				given: { type: 'list of items', about: 'Always empty with a key.' },
				favourites: {
					type: 'list of item IDs',
					about: 'Your favourites, if the key may read those.'
				},
				teams: { type: 'list of text', about: 'Always empty with a key.' },
				invitations: { type: 'list', about: 'Always empty with a key.' },
				betas: {
					type: 'versions by item ID',
					about: 'The newest beta of each item that has one you haven’t released.'
				},
				collaborators: { type: 'object', about: 'Always empty with a key.' },
				credited: { type: 'object', about: 'Always empty with a key.' }
			})
		},
		ITEM_FIELDS
	],
	example: { path: versioned(WORKSHOP_MINE_API), answer: mineAnswer }
};

export const NUMBERS_CALL: ApiCall = {
	id: 'item-numbers',
	name: 'Your items’ numbers',
	method: 'GET',
	path: versioned(WORKSHOP_NUMBERS_API),
	about: 'What each of your items gained each day.',
	needs: 'workshop.items:read',
	notes: ['They’re counts, with nobody behind them.', VERSION_NOTE],
	fields: [
		{
			title: 'The answer',
			fields: rows<WorkshopNumbers>({
				since: { type: 'date', optional: true, about: 'The first day anything was counted.' },
				items: { type: 'list of items', about: 'Those you published or work on.' }
			})
		},
		{
			title: 'Each item',
			fields: rows<ItemNumbers>({
				id: { type: 'item ID', about: 'The item.' },
				kind: { type: 'text', about: 'What it is.', values: WORKSHOP_KINDS },
				name: { type: 'text', about: 'Its name.' },
				downloads: { type: 'number', about: 'How many times it was downloaded, ever.' },
				days: { type: 'list of days', about: 'Each day it gained anything, by version.' }
			})
		},
		{
			title: 'Each day',
			about: 'A list of five numbers, in this order.',
			fields: [
				{
					name: '1',
					type: 'number',
					required: true,
					about: 'The day, counted from 1 January 1970.'
				},
				{ name: '2', type: 'version', required: true, about: 'The version, or 0 for favourites.' },
				{ name: '3', type: 'number', required: true, about: 'Downloads by new people.' },
				{ name: '4', type: 'number', required: true, about: 'Downloads by people who had it.' },
				{ name: '5', type: 'number', required: true, about: 'Favourites gained, less those lost.' }
			]
		}
	],
	example: {
		path: versioned(WORKSHOP_NUMBERS_API),
		answer: {
			since: '2026-12-26',
			items: [
				{
					id: ITEM,
					kind: MOTION_KIND,
					name: item.name,
					downloads: 12,
					days: [[20813, FIRST_VERSION, 12, 0, 0]]
				}
			]
		} satisfies WorkshopNumbers
	}
};

const PUBLISH_FIELDS: CallFields = {
	title: 'What to send',
	fields: rows<Omit<WorkshopPublishRequest, 'as' | 'id' | 'beta' | 'accounts'>>({
		kind: { type: 'text', about: 'What it is.', values: WORKSHOP_KINDS },
		name: { type: 'text', about: `Its name, up to ${MAX_NAME} characters.` },
		about: {
			type: 'text',
			about: `Its description, up to ${MAX_ABOUT} characters. It can be empty.`
		},
		game: {
			type: 'game ID',
			optional: true,
			about: 'The game it’s for: its ID, or its item ID if it’s from the Workshop.'
		},
		players: {
			type: 'min and max',
			optional: true,
			about: 'How many players it suits, such as {"min": 5, "max": 12}.'
		},
		tags: { type: 'list of text', about: `Up to ${MAX_TAGS} of its kind’s tags, listed below.` },
		ai: { type: 'list of text', about: AI_ABOUT, values: AI_VALUES },
		notes: {
			type: 'text',
			about: `What changed in this version, up to ${MAX_NOTES} characters. It can be empty.`
		},
		access: {
			type: 'text',
			about: 'Who sees it: everyone, anyone with its link, or only people you add.',
			values: WORKSHOP_ACCESS
		},
		update: {
			type: 'text',
			about:
				'Who needs the new version. From 2.4, everyone makes it 3.0, storyteller 2.5 and fix 2.4.1.',
			values: VERSION_UPDATES
		},
		over: {
			type: 'version',
			optional: true,
			about:
				'For a new version: the one it takes the place of, so you never replace someone’s changes.'
		},
		needs: {
			type: 'list of item IDs',
			about: `Workshop items it needs, which download with it. Up to ${MAX_NEEDS}.`
		},
		file: {
			type: 'the file',
			about: `The item itself, up to ${MAX_FILE / 1000} kB. Packs of pictures or sounds can be larger.`
		},
		tests: { type: 'tests file', optional: true, about: 'Its tests, if it has any.' },
		pictures: {
			type: 'object',
			optional: true,
			about: `logo, and pictures, a list of up to ${MAX_PICTURES}. Each is a data: URL up to ${MAX_PICTURE_BYTES / 1000} kB, or a hash it has.`
		},
		credits: {
			type: 'list of objects',
			optional: true,
			about: `Up to ${MAX_CREDITED_PARTS} parts, each its place (such as item or characters.<id>) and its people.`
		},
		languages: {
			type: 'object',
			optional: true,
			about: 'The language it’s written in, and its words in others.'
		},
		checksum: {
			type: 'text',
			about: 'Shows that the file arrived whole. The script below works it out.'
		}
	})
};

const TAG_FIELDS: CallFields = {
	title: 'Tags',
	about: 'Kinds that aren’t here have no tags yet.',
	fields: WORKSHOP_KINDS.filter((kind) => tagsOf(kind).length > 0).map((kind) => ({
		name: kind,
		type: 'tags',
		required: false,
		about: '',
		values: tagsOf(kind)
	}))
};

/** Why a publish didn't happen; only a session names accounts, so a key never gets `who`. */
const REASONS: Record<
	Exclude<Extract<WorkshopPublishResult, { ok: false }>['reason'], 'who'>,
	string
> = {
	'not-found': 'There’s no item with that ID.',
	'not-yours': 'The item belongs to someone else.',
	'kind-changed': 'A new version has to be the same kind as the item.',
	full: `You already have ${MAX_ITEMS_PER_AUTHOR} items, which is the most an account can have.`,
	'no-room': 'There’s no space left for its file.',
	'needs-missing': 'An item it needs isn’t in the Workshop.',
	'needs-private': 'It needs an item that fewer people can see than this one.',
	newer: 'Someone published a newer version. To replace it, send its number (newest) as over.',
	picture: 'A picture couldn’t be read, or the item no longer has it.',
	'taken-off': 'It credits someone who was taken off the item because they asked.'
};

const PUBLISH_ANSWER: readonly CallFields[] = [
	{
		title: 'The answer',
		fields: [
			{ name: 'ok', type: 'true or false', required: true, about: 'Whether it was published.' },
			{ name: 'id', type: 'item ID', required: false, about: 'The item’s ID, when ok is true.' },
			{
				name: 'version',
				type: 'version',
				required: false,
				about: `Its version, when ok is true, ${VERSION}.`
			},
			{ name: 'reason', type: 'text', required: false, about: 'Why not, when ok is false.' }
		]
	},
	{
		title: 'Reasons',
		about: 'These come with status 200, so check ok as well.',
		fields: Object.entries(REASONS).map(([name, about]) => ({
			name,
			type: 'reason',
			required: false,
			about
		}))
	}
];

const publishNotes = [
	'If the file has a problem, error says what it is.',
	'The account needs a username. To publish as a team, make the key on the team’s own account.',
	'You can publish up to 10 times a minute.'
];

const publishBody: WorkshopPublishRequest = {
	kind: MOTION_KIND,
	name: item.name,
	about: item.about,
	tags: [],
	ai: [],
	notes: '',
	access: 'everyone',
	update: 'everyone',
	needs: [],
	file,
	checksum
};

export const PUBLISH_CALL: ApiCall = {
	id: 'publish',
	name: 'Publish an item',
	method: 'POST',
	path: versioned(WORKSHOP_PUBLISH_API),
	about: 'Puts something new in the Workshop.',
	needs: 'workshop.items:write',
	notes: [
		'The key has to reach all your items, not only some.',
		`Every kind needs a game but these: ${['game', ...WORKSHOP_KINDS.filter(fitsAnyGame)].join(', ')}.`,
		...publishNotes
	],
	fields: [PUBLISH_FIELDS, TAG_FIELDS, ...PUBLISH_ANSWER],
	example: {
		path: versioned(WORKSHOP_PUBLISH_API),
		body: publishBody,
		answer: { ok: true, id: ITEM, version: FIRST_VERSION } satisfies WorkshopPublishResult
	},
	fileGuide: true,
	checksum: true
};

export const VERSION_CALL: ApiCall = {
	id: 'publish-version',
	name: 'Publish a version',
	method: 'POST',
	path: versioned(WORKSHOP_PUBLISH_API),
	about: 'Updates an item that’s already in the Workshop, for everyone or for beta testers first.',
	needs: 'workshop.versions:write',
	notes: [
		'Send everything again, not only what changed. Without pictures, it keeps those it had.',
		...publishNotes
	],
	fields: [
		{
			...PUBLISH_FIELDS,
			fields: [
				...rows<
					Required<Pick<WorkshopPublishRequest, 'id'>> & Pick<WorkshopPublishRequest, 'beta'>
				>({
					id: { type: 'item ID', about: 'The item this is a new version of.' },
					beta: {
						type: 'true or false',
						optional: true,
						about: 'Send true to give it to beta testers only, until you release it.'
					}
				}),
				...PUBLISH_FIELDS.fields
			]
		},
		TAG_FIELDS,
		...PUBLISH_ANSWER
	],
	example: {
		path: versioned(WORKSHOP_PUBLISH_API),
		body: {
			id: ITEM,
			beta: true,
			...publishBody,
			notes: 'A softer glow.',
			update: 'storyteller'
		} satisfies WorkshopPublishRequest,
		answer: { ok: true, id: ITEM, version: NEXT } satisfies WorkshopPublishResult
	},
	fileGuide: true,
	checksum: true
};

export const RELEASE_CALL: ApiCall = {
	id: 'release',
	name: 'Release a beta',
	method: 'POST',
	path: itemCall('release'),
	about: 'Gives everyone a version that only beta testers had.',
	needs: 'workshop.versions:write',
	notes: [ITEM_NOTE],
	fields: [
		{
			title: 'What to send',
			fields: [
				{
					name: 'version',
					type: 'version',
					required: true,
					about: `The beta’s version, ${VERSION}. “Your items” lists it under betas.`
				}
			]
		},
		DONE
	],
	example: {
		path: versioned(itemPath(ITEM, 'release')),
		body: { version: NEXT },
		answer: { ok: true }
	}
};

export const SHARE_CALL: ApiCall = {
	id: 'share',
	name: 'Change who sees it',
	method: 'POST',
	path: itemCall('share'),
	about: 'Changes who an item is shared with, or its beta code.',
	needs: 'workshop.pages:write',
	notes: [ITEM_NOTE],
	fields: [
		{
			title: 'What to send',
			about: 'One of these, never both.',
			fields: [
				{
					name: 'access',
					type: 'text',
					required: false,
					about: 'Who sees it: everyone, anyone with its link, or only people you add.',
					values: WORKSHOP_ACCESS
				},
				{
					name: 'code',
					type: 'text',
					required: false,
					about: 'Makes a new beta code, which replaces the old one, or turns the code off.',
					values: ['new', 'off']
				}
			]
		},
		{
			title: 'The answer',
			fields: [
				{ name: 'ok', type: 'true or false', required: true, about: 'Whether it changed.' },
				{ name: 'access', type: 'text', required: false, about: 'Who sees it now.' },
				{
					name: 'betaCode',
					type: 'object',
					required: false,
					about: 'The code, if it has one, and uses: how many times it was entered.'
				},
				{
					name: 'reason',
					type: 'text',
					required: false,
					about:
						'When ok is false, always needs-private: it needs an item that fewer people can see.'
				}
			]
		}
	],
	example: {
		path: versioned(itemPath(ITEM, 'share')),
		body: { access: 'link' } satisfies ShareChange,
		answer: { ok: true, access: 'link', betaCode: { uses: 0 } } satisfies ShareResult
	}
};

export const AI_CALL: ApiCall = {
	id: 'ai-statement',
	name: 'Change the AI statement',
	method: 'POST',
	path: itemCall('ai'),
	about: 'Changes what an item says about how AI was used to make it.',
	needs: 'workshop.pages:write',
	notes: [ITEM_NOTE],
	fields: [
		{
			title: 'What to send',
			fields: [
				{ name: 'parts', type: 'list of text', required: true, about: AI_ABOUT, values: AI_VALUES }
			]
		},
		DONE
	],
	example: {
		path: versioned(itemPath(ITEM, 'ai')),
		body: { parts: ['words'] satisfies AiPart[] },
		answer: { ok: true }
	}
};

export const FAVOURITE_CALL: ApiCall = {
	id: 'favourite',
	name: 'Change a favourite',
	method: 'POST',
	path: itemCall('favourite'),
	about: 'Adds an item to your favourites, or takes it off.',
	needs: 'workshop.favourites:write',
	notes: [ITEM_NOTE, '“Your items” lists your favourites, for a key that may read them.'],
	fields: [
		{
			title: 'What to send',
			fields: [
				{
					name: 'on',
					type: 'true or false',
					required: true,
					about: 'Whether it’s a favourite from now on.'
				}
			]
		},
		{
			title: 'The answer',
			fields: rows<FavouriteResult>({
				favourite: { type: 'true or false', about: 'Whether it’s a favourite now.' },
				favourites: { type: 'number', about: 'How many people have it as a favourite.' }
			})
		}
	],
	example: {
		path: versioned(itemPath(ITEM, 'favourite')),
		body: { on: true },
		answer: { favourite: true, favourites: 1 } satisfies FavouriteResult
	}
};
