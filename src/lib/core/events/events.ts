/**
 * Events: conventions and other gatherings that people run outside the app (plan M229; Trevor,
 * 2026-12-29: "a place you could see upcoming events (in person or conventions)"). Anyone reads
 * them, signed in or not. Anyone signed in suggests one, and an admin looks at it before it
 * shows. A game people schedule in the app is something else (core/schedule/schedule.ts).
 *
 *   GET   /api/events                       -> EventsAnswer
 *   GET   /api/events/<id>/picture/<hash>   one of its pictures
 *   POST  /api/events                       SaveEvent -> SavedEvent, suggests or changes one
 *   POST  /api/events/remove                { id } -> EventsAnswer
 *   POST  /api/events/add                   AddEvent -> EventsAnswer, for admins (404 to others)
 *   POST  /api/events/approve               AddEvent -> EventsAnswer, for whoever suggested it
 *
 * What an admin edits before it shows goes back to whoever suggested it, and is posted once they
 * approve it (Trevor, 2027-01-01: "so they approve changes before posting"). Unanswered, it goes
 * as any that waits does.
 *
 * With an API key the same addresses suggest, change and take back what the key's account
 * suggested, and answer with a KeyedEvent; only the app lets one in.
 *
 * Nobody says here that they are going, and the app keeps who suggested an event only until it is
 * posted or declined.
 */
import { COUNTRY_CODES, type CountryCode } from '#lib/core/profile/country-flags.ts';
import { parseLink, parseLinks, type ProfileLink } from '#lib/core/profile/links.ts';
import { isImageHash } from '#lib/core/sync/room-images.ts';
import { isSlug, slugOf } from '#lib/core/text/slug.ts';
import {
	MAX_PICTURES_CHARS,
	readPictures,
	type ItemPictures
} from '#lib/core/workshop/workshop-pictures.ts';

export const EVENTS_API = '/api/events';
export const EVENTS_ADD_API = `${EVENTS_API}/add`;
export const EVENTS_APPROVE_API = `${EVENTS_API}/approve`;
export const EVENTS_REMOVE_API = `${EVENTS_API}/remove`;

export const MAX_EVENT_NAME = 80;
export const MAX_EVENT_ABOUT = 1500;
/** The venue, the city and the tickets' price. */
export const MAX_EVENT_LINE = 100;
/** Its longest request: its pictures, and room for the rest. */
export const MAX_EVENT_CHARS = MAX_PICTURES_CHARS + 20_000;
/** How many one account may have waiting for an admin at a time. */
export const MAX_WAITING_EACH = 5;
/** And how many events there may be, those waiting too. */
export const MAX_EVENTS = 500;
/** One nobody has looked at goes this long after it was suggested; the privacy page says so. */
const WAIT_DAYS = 90;
/** How many days one lasts at most, and how far ahead it may start. */
const MAX_EVENT_DAYS = 60;
const MAX_DAYS_AHEAD = 3 * 366;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Countries and territories by their ISO codes; a part of one (Wales) goes by the whole. */
export const EVENT_COUNTRIES = COUNTRY_CODES.filter((code) => code.length === 2);

/** Who may come, as the organiser says it. */
export const EVENT_AGES = ['everyone', 'with-adult', 'adults'] as const;
export type EventAges = (typeof EVENT_AGES)[number];

/** What is played there (Trevor, 2027-01-02: "allow for filtering by event type"), as many as fit. */
export const EVENT_TYPES = [
	'social-deduction',
	'board-games',
	'role-playing',
	'card-games',
	'wargames'
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** A day as the event's own place has it: `2027-07-09`. */
export type EventDay = string;

/** Where it is held; none for one online. */
export interface EventPlace {
	/** A public place, never someone's home. */
	venue: string;
	city: string;
	country: CountryCode;
}

export interface EventContent extends ItemPictures {
	name: string;
	/** In the order of EVENT_TYPES; none where nobody said. */
	types?: EventType[];
	about: string;
	/** The organiser's page `about` is quoted from, word for word; without it, they are our words. */
	quoted?: ProfileLink;
	from: EventDay;
	to: EventDay;
	place?: EventPlace;
	/** Its own site, which everything here is checked against. */
	site: ProfileLink;
	tickets?: string;
	ages?: EventAges;
	/** The page with its rules of conduct. */
	conduct?: ProfileLink;
	links: ProfileLink[];
}

/** What an admin may change of one, in the order its page has them. */
export const EVENT_PARTS = [
	'name',
	'types',
	'when',
	'where',
	'tickets',
	'ages',
	'site',
	'about',
	'quoted',
	'pictures',
	'conduct',
	'links'
] as const;
export type EventPart = (typeof EVENT_PARTS)[number];

export interface AppEvent extends EventContent {
	id: string;
	/** When an admin last checked it. */
	checked: number;
}

/** One an admin hasn't looked at yet, shown to them and to whoever suggested it. */
export interface WaitingEvent extends EventContent {
	id: string;
	/** Who suggested it, for the admins; none without a username. */
	by?: string;
	/** When it was last saved, which an admin's Add and its sender's Approve name. */
	saved: number;
	/** What an admin changed that whoever suggested it hasn't approved yet. */
	edited?: EventPart[];
}

/** `saved` is that of the one they looked at; it is refused (409) when it changed since. */
export interface AddEvent {
	id: string;
	saved: number;
}

/** As it is kept: `by` is the account that suggested it, until `checked`. */
export interface StoredEvent extends EventContent {
	id: string;
	checked?: number;
	by?: string;
	/** When it was suggested, until `checked`. */
	suggested?: number;
	/** When it was last saved, until `checked`. */
	saved?: number;
	/** As in WaitingEvent: it is its sender's turn. */
	edited?: EventPart[];
}

export interface EventsAnswer {
	/** Those not over yet, the next first. */
	events: AppEvent[];
	/** All of them for an admin, else the reader's own. */
	waiting: WaitingEvent[];
}

/** New pictures are `data:` URLs, and those it has already their hashes. */
export interface SaveEvent extends EventContent {
	/** The event it changes; a new one without. */
	id?: string;
}

export interface SavedEvent extends EventsAnswer {
	/** The one that was saved. */
	saved: string;
}

/** What a key that suggested, changed or took one back is told. */
export interface KeyedEvent {
	ok: true;
	id: string;
}

/**
 * A place in Google Maps (Trevor, 2027-01-02), opened only when someone presses it. Its own search
 * address, which needs no key: developers.google.com/maps/documentation/urls/get-started.
 */
export const mapUrl = (place: string): string =>
	`https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: place })}`;

export const eventPicturePath = (id: string, hash: string): string =>
	`${EVENTS_API}/${id}/picture/${hash}`;

export function parseEventPicture(path: string): { id: string; hash: string } | undefined {
	const [, id, hash] = /^\/api\/events\/([^/]+)\/picture\/([^/]+)$/.exec(path) ?? [];
	return isSlug(id) && isImageHash(hash) ? { id, hash } : undefined;
}

const dayStart = (day: EventDay): number => Date.parse(`${day}T00:00:00Z`);

export const isEventDay = (value: unknown): value is EventDay =>
	typeof value === 'string' &&
	/^\d{4}-\d{2}-\d{2}$/.test(value) &&
	!Number.isNaN(dayStart(value)) &&
	new Date(dayStart(value)).toISOString().startsWith(value);

/** The day it is where a day ends last, so that an event stays up until it is over there. */
export const lastToday = (now: number): EventDay =>
	new Date(now - 12 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const isOver = ({ to }: Pick<EventContent, 'to'>, now: number): boolean =>
	to < lastToday(now);

/** Whether an event may be on these days, as far as `now` knows. */
export const daysFit = (from: EventDay, to: EventDay, now: number): boolean =>
	isEventDay(from) &&
	isEventDay(to) &&
	from <= to &&
	!isOver({ to }, now) &&
	dayStart(to) - dayStart(from) < MAX_EVENT_DAYS * DAY_MS &&
	dayStart(from) - now < MAX_DAYS_AHEAD * DAY_MS;

/** Trimmed; undefined for none, or too much. */
function words(value: unknown, most: number): string | undefined {
	const text = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
	return text && text.length <= most ? text : undefined;
}
const line = (value: unknown, most = MAX_EVENT_LINE) => words(value, most)?.replace(/\s+/g, ' ');

/** What isn't given is fine; what is given must read. */
const optional = <T>(value: unknown, read: (value: unknown) => T | undefined) => {
	const given = value !== undefined && value !== '';
	const found = given ? read(value) : undefined;
	return { found, wrong: given && found === undefined };
};

function readPlace(value: unknown): EventPlace | undefined {
	const { venue, city, country } = (value ?? {}) as Record<string, unknown>;
	const [where, town] = [line(venue), line(city)];
	const code = EVENT_COUNTRIES.find((each) => each === country);
	return where && town && code ? { venue: where, city: town, country: code } : undefined;
}

/** Each once, in our order; undefined when one isn't a type. */
function readTypes(value: unknown): EventType[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const types = EVENT_TYPES.filter((type) => value.includes(type));
	return types.length === new Set(value).size ? types : undefined;
}

/** What someone asked to save; undefined when it isn't an event. */
export function readSaveEvent(body: unknown, now: number): SaveEvent | undefined {
	if (typeof body !== 'object' || body === null) return undefined;
	const asked = body as Record<string, unknown>;
	const { id, from, to } = asked;
	const name = line(asked.name, MAX_EVENT_NAME);
	const site = parseLink(asked.site);
	const pictures = readPictures({ logo: asked.logo, pictures: asked.pictures });
	const about = optional(asked.about, (value) => words(value, MAX_EVENT_ABOUT));
	const types = optional(asked.types, readTypes);
	const quoted = optional(asked.quoted, parseLink);
	const place = optional(asked.place, readPlace);
	const tickets = optional(asked.tickets, (value) => line(value));
	const ages = optional(asked.ages, (value) => EVENT_AGES.find((each) => each === value));
	const conduct = optional(asked.conduct, parseLink);
	if (!name || !site || !pictures) return undefined;
	if (!daysFit(from as EventDay, to as EventDay, now)) return undefined;
	if ([about, types, quoted, place, tickets, ages, conduct].some(({ wrong }) => wrong))
		return undefined;
	if (id !== undefined && !isSlug(id)) return undefined;
	return {
		...(id !== undefined && { id }),
		name,
		...(types.found?.length && { types: types.found }),
		about: about.found ?? '',
		...(about.found && quoted.found && { quoted: quoted.found }),
		from: from as EventDay,
		to: to as EventDay,
		...(place.found && { place: place.found }),
		site,
		...(tickets.found && { tickets: tickets.found }),
		...(ages.found && { ages: ages.found }),
		...(conduct.found && { conduct: conduct.found }),
		links: parseLinks(asked.links) ?? [],
		...pictures
	};
}

/** Everything in it that someone wrote, for the check of its words. */
export const eventWords = ({
	name,
	about,
	quoted,
	place,
	site,
	tickets,
	conduct,
	links
}: EventContent) => [
	name,
	about,
	quoted,
	place?.venue,
	place?.city,
	tickets,
	site,
	conduct,
	...links
];

/** Every picture an event shows, by its hash. */
export const eventPictures = ({ logo, pictures }: ItemPictures): string[] => [
	...(logo ? [logo] : []),
	...pictures
];

/** Whether it goes: it is over, or it waited too long. */
export const isDone = (event: StoredEvent, now: number): boolean =>
	isOver(event, now) || (!isChecked(event) && (event.suggested ?? 0) < now - WAIT_DAYS * DAY_MS);

export const isChecked = (event: StoredEvent): event is AppEvent => event.checked !== undefined;

/** The next first; of two that start together, the shorter. */
export const byDay = (a: EventContent, b: EventContent): number =>
	a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.name.localeCompare(b.name);

/** Who asks: `admin` changes any event, and what they add shows at once. */
export interface EventWriter {
	account: string;
	admin: boolean;
}

export const mayChange = (event: StoredEvent, { account, admin }: EventWriter): boolean =>
	admin || (!isChecked(event) && event.by === account);

/** Whose turn it is: whoever suggested it, once an admin changed it. */
export const mayApprove = (event: StoredEvent, { account }: EventWriter): boolean =>
	!isChecked(event) && event.by === account && event.edited !== undefined;

const partOf = (event: EventContent, part: EventPart): unknown =>
	({
		...event,
		when: [event.from, event.to],
		where: event.place && [event.place.venue, event.place.city, event.place.country],
		pictures: [event.logo, event.pictures]
	})[part];

/** What is still to approve once `after` takes the place of `before`; undefined for nothing. */
function editedParts(before: StoredEvent, after: EventContent): EventPart[] | undefined {
	const parts = EVENT_PARTS.filter(
		(part) =>
			before.edited?.includes(part) ||
			JSON.stringify(partOf(before, part)) !== JSON.stringify(partOf(after, part))
	);
	return parts.length ? parts : undefined;
}

export type SaveRefusal = 'gone' | 'full' | 'waiting';

/**
 * The events after `asked` is saved, with its pictures by their hashes; or why it can't be: the
 * one it changes is gone, or not theirs; there is no room; or too many of theirs wait already.
 */
export function savedEvents(
	events: readonly StoredEvent[],
	{ id, ...content }: SaveEvent,
	writer: EventWriter,
	now: number
): { events: StoredEvent[]; id: string } | SaveRefusal {
	if (id !== undefined) {
		const old = events.find((event) => event.id === id);
		if (!old || !mayChange(old, writer)) return 'gone';
		// Its sender's own change goes to the admins again; an admin's goes to its sender.
		const edited = old.by === writer.account ? undefined : editedParts(old, content);
		const saved: StoredEvent = {
			...content,
			id,
			...(isChecked(old)
				? { checked: now }
				: { by: old.by, suggested: old.suggested, saved: now, ...(edited && { edited }) })
		};
		return { events: events.map((event) => (event === old ? saved : event)), id };
	}
	if (events.length >= MAX_EVENTS) return 'full';
	const theirs = events.filter((event) => !isChecked(event) && event.by === writer.account);
	if (!writer.admin && theirs.length >= MAX_WAITING_EACH) return 'waiting';
	const made = slugOf(
		content.name,
		// Its address can't be one of ours.
		['add', 'approve', 'remove', ...events.map((event) => event.id)],
		'event'
	);
	const saved: StoredEvent = {
		...content,
		id: made,
		...(writer.admin ? { checked: now } : { by: writer.account, suggested: now, saved: now })
	};
	return { events: [...events, saved], id: made };
}

/** One that is posted, without who suggested it. */
export function checkedEvent(
	{ by, suggested, saved, edited, ...event }: StoredEvent,
	now: number
): AppEvent {
	void by;
	void suggested;
	void saved;
	void edited;
	return { ...event, checked: now };
}

/** Where a list can be narrowed to: everything, what is online, or one country. */
export type EventWhere = 'all' | 'online' | CountryCode;

export function matchesEvent(
	event: EventContent,
	asked: string,
	where: EventWhere,
	type: EventType | 'all' = 'all'
): boolean {
	const { name, about, place, types } = event;
	if (type !== 'all' && !types?.includes(type)) return false;
	if (where === 'online' ? place : where !== 'all' && place?.country !== where) return false;
	const text = [name, about, place?.venue, place?.city].join(' ').toLowerCase();
	return asked
		.toLowerCase()
		.split(/\s+/)
		.every((word) => text.includes(word));
}
