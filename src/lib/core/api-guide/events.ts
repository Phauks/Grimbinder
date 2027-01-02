/** The calls about events people run outside the app (plan M229; Trevor, 2027-01-01). */
import { SITE_URL } from '#lib/core/brand.ts';
import {
	EVENT_AGES,
	EVENT_PARTS,
	EVENT_TYPES,
	EVENTS_API,
	EVENTS_REMOVE_API,
	eventPicturePath,
	MAX_EVENT_ABOUT,
	MAX_EVENT_LINE,
	MAX_EVENT_NAME,
	MAX_WAITING_EACH,
	type AppEvent,
	type EventPlace,
	type EventsAnswer,
	type KeyedEvent,
	type SaveEvent,
	type WaitingEvent
} from '#lib/core/events/events.ts';
import { MAX_LINKS } from '#lib/core/profile/links.ts';
import { rows } from '#lib/core/workshop/file-guide/guide.ts';
import { MAX_PICTURE_BYTES, MAX_PICTURES } from '#lib/core/workshop/workshop-pictures.ts';
import type { ApiCall, CallFields } from './guide.ts';
import { versioned } from './version.ts';

const HASH = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
const DICE = {
	name: 'Dice Weekend',
	types: ['board-games', 'role-playing'],
	about: 'Three days of games.',
	from: '2027-07-09',
	to: '2027-07-11',
	place: { venue: 'Town Hall', city: 'Galway', country: 'ie' },
	site: 'https://example.com/dice',
	tickets: 'From €20',
	ages: 'with-adult',
	links: ['https://discord.gg/example'],
	pictures: []
} as const satisfies Omit<SaveEvent, 'links' | 'pictures' | 'types'> & {
	types: readonly string[];
	links: readonly string[];
	pictures: readonly string[];
};
const ID = 'dice-weekend';

/** What both an event that shows and one that is suggested have. */
const DETAILS = {
	name: { type: 'text', about: `What it’s called, in ${MAX_EVENT_NAME} characters at most.` },
	types: {
		type: 'list of text',
		optional: true,
		about: 'What’s played there.',
		values: EVENT_TYPES
	},
	from: { type: 'day', about: 'Its first day where it’s held, such as 2027-07-09.' },
	to: { type: 'day', about: 'Its last day, the same as from when it’s one day.' },
	place: { type: 'place', optional: true, about: 'Where it’s held. Left out when it’s online.' },
	site: { type: 'https link', about: 'The event’s own website.' },
	tickets: {
		type: 'text',
		optional: true,
		about: `What a ticket costs, in ${MAX_EVENT_LINE} characters at most.`
	},
	ages: {
		type: 'text',
		optional: true,
		about: 'Who may come, as the organiser says it.',
		values: EVENT_AGES
	},
	conduct: { type: 'https link', optional: true, about: 'The page with its rules of conduct.' },
	links: { type: 'list of https links', about: `Its other pages, ${MAX_LINKS} at most.` }
} as const;

const SHOWN = {
	id: { type: 'text', about: `The end of its page’s address, ${SITE_URL}/events/<id>.` },
	...DETAILS,
	about: { type: 'text', about: 'What it is, or empty.' },
	quoted: {
		type: 'https link',
		optional: true,
		about: 'The organiser’s page that about is quoted from.'
	},
	logo: { type: 'picture hash', optional: true, about: 'Its logo.' },
	pictures: { type: 'list of picture hashes', about: 'Its other pictures.' }
} as const;

const PLACE: CallFields = {
	title: 'place',
	fields: rows<EventPlace>({
		venue: { type: 'text', about: 'A public place, never someone’s home.' },
		city: { type: 'text', about: 'The city or town.' },
		country: { type: 'text', about: 'Its two-letter ISO code in small letters, such as ie.' }
	})
};

export const EVENTS_CALL: ApiCall = {
	id: 'events',
	name: 'Events',
	method: 'GET',
	path: versioned(EVENTS_API),
	about: 'Conventions and other events on the Events page, the next one first.',
	needs: 'none',
	also: [{ scope: 'events.suggested:read', adds: 'the events you suggested, in waiting' }],
	notes: [
		'An event leaves the list once it’s over.',
		'A page on any site can ask for it from the browser.'
	],
	fields: [
		{
			title: 'The answer',
			fields: rows<EventsAnswer>({
				events: { type: 'list of events', about: 'The ones everyone sees.' },
				waiting: {
					type: 'list of events',
					about: 'The ones you suggested that we haven’t checked yet. Empty without a key.'
				}
			})
		},
		{
			title: 'Each event',
			fields: rows<AppEvent>({
				...SHOWN,
				checked: { type: 'time', about: 'When we last checked it, in milliseconds since 1970.' }
			})
		},
		PLACE,
		{
			title: 'Each event in waiting',
			about: 'It has saved in place of checked.',
			fields: rows<Pick<WaitingEvent, 'saved' | 'edited'>>({
				saved: { type: 'time', about: 'When it was last changed.' },
				edited: {
					type: 'list of text',
					optional: true,
					about: 'What we changed, for you to approve in the app.',
					values: EVENT_PARTS
				}
			})
		}
	],
	example: {
		path: versioned(EVENTS_API),
		answer: { events: [{ ...DICE, id: ID, logo: HASH, checked: 1798822800000 }], waiting: [] }
	}
};

export const EVENT_PICTURE_CALL: ApiCall = {
	id: 'event-picture',
	name: 'An event’s picture',
	method: 'GET',
	path: `${versioned(EVENTS_API)}/<id>/picture/<hash>`,
	about: 'An event’s logo, or one of its other pictures.',
	needs: 'none',
	notes: [
		'<hash> is in the event’s logo or pictures.',
		'The answer is the picture itself, not JSON.'
	],
	fields: [],
	example: { path: versioned(eventPicturePath(ID, HASH)) }
};

const DONE: CallFields = {
	title: 'The answer',
	fields: rows<KeyedEvent>({
		ok: { type: 'true', about: 'It’s done.' },
		id: { type: 'text', about: 'The event’s ID.' }
	})
};

export const SUGGEST_CALL: ApiCall = {
	id: 'suggest-event',
	name: 'Suggest an event',
	method: 'POST',
	path: versioned(EVENTS_API),
	about: 'Suggests an event for the Events page, or changes one you suggested.',
	needs: 'events.suggested:write',
	notes: [
		'Nobody else sees it until we’ve checked it, and you’re told in the app what we decided.',
		'If we edit it first, it’s posted once you approve that in the app.',
		`You can have ${MAX_WAITING_EACH} waiting at once, for 90 days at most.`,
		'Once it’s on the Events page, a key can’t change it.',
		'We take a photo’s location and camera details off.'
	],
	fields: [
		{
			title: 'What to send',
			fields: rows<SaveEvent>({
				id: { type: 'text', optional: true, about: 'The waiting event to change, sent whole.' },
				...DETAILS,
				about: {
					type: 'text',
					about: `What it is, in ${MAX_EVENT_ABOUT} characters at most. It can be empty.`
				},
				quoted: {
					type: 'https link',
					optional: true,
					about: 'The organiser’s page, when about is quoted from it.'
				},
				logo: { type: 'data: URL', optional: true, about: 'Its logo, or the hash it has already.' },
				pictures: {
					type: 'list of data: URLs',
					about: `${MAX_PICTURES} at most: PNG, JPEG or WebP, ${MAX_PICTURE_BYTES / 1000} KB each.`
				}
			})
		},
		PLACE,
		DONE
	],
	example: {
		path: versioned(EVENTS_API),
		body: DICE,
		answer: { ok: true, id: ID } satisfies KeyedEvent
	}
};

export const TAKE_BACK_CALL: ApiCall = {
	id: 'take-back-event',
	name: 'Take an event back',
	method: 'POST',
	path: versioned(EVENTS_REMOVE_API),
	about: 'Deletes an event you suggested that we haven’t checked yet.',
	needs: 'events.suggested:write',
	notes: [],
	fields: [
		{
			title: 'What to send',
			fields: rows<{ id: string }>({ id: { type: 'text', about: 'The event’s ID.' } })
		},
		DONE
	],
	example: {
		path: versioned(EVENTS_REMOVE_API),
		body: { id: ID },
		answer: { ok: true, id: ID } satisfies KeyedEvent
	}
};
