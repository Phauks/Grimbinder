/**
 * Games scheduled ahead (plan M117; Trevor, 2026-12-18: "allow ppl to schedule games in groups
 * or on their own accounts, so that ppl can join ... even if the storyteller isn't there right
 * away, or people don't know who will be there"). Anyone signed in posts a game for a date and
 * time; people answer Going, Maybe or Can't go (M240), so everyone sees who will come; its poster
 * can make co-hosts, who may change and open it; a game can be posted with its
 * host still needed, and someone going can take it. When the host opens the game, its room
 * code reaches everyone going. A scheduled game is its own record, not a room: a room needs the
 * host's device, so it can't wait days ahead.
 */
import {
	parsePlayers,
	parseTags,
	type PublicPlayers,
	type PublicTag
} from '#lib/core/sync/public-games.ts';

/** `GET` your games; `POST` a new one. */
export const SCHEDULE_API = '/api/scheduled';
/** `POST` a group's games (its code in the body, never the URL). */
export const SCHEDULE_GROUP_API = '/api/scheduled/group';
/** `GET` the games anyone may see. */
export const SCHEDULE_PUBLIC_API = '/api/scheduled/public';

/** What can be done to one game, each `POST` to its path. */
export const SCHEDULE_ACTIONS = [
	'edit',
	'cancel',
	'going',
	'answer',
	'cohost',
	'host',
	'open',
	'here',
	'cover',
	'remind',
	'place'
] as const;
export type ScheduleAction = (typeof SCHEDULE_ACTIONS)[number];

/** A game's id: ten letters and digits, unguessable, so its link is how it is shared. */
export const SCHEDULE_ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
export const SCHEDULE_ID_LENGTH = 10;

export const schedulePath = (id: string) => `${SCHEDULE_API}/${id}`;
export const scheduleActionPath = (id: string, action: ScheduleAction) =>
	`${SCHEDULE_API}/${id}/${action}`;

/**
 * A game's cover picture (plan M240), named by the hash of its bytes, so it can be kept a day.
 */
export const scheduleCoverPath = (id: string, hash: string) =>
	`${SCHEDULE_API}/${id}/cover/${hash}`;
export function parseScheduleCoverPath(pathname: string): { id: string; hash: string } | undefined {
	const match = pathname.match(/^(.*)\/cover\/([0-9a-f]{64})$/);
	const game = match && parseSchedulePath(match[1]);
	return game && !game.action ? { id: game.id, hash: match[2] } : undefined;
}

/** The game's id in a path under SCHEDULE_API, and the action if any; undefined otherwise. */
export function parseSchedulePath(
	pathname: string
): { id: string; action?: ScheduleAction } | undefined {
	const match = pathname.match(/^\/api\/scheduled\/([a-z0-9]{10})(?:\/([a-z]+))?$/);
	if (!match || ![...match[1]].every((c) => SCHEDULE_ID_ALPHABET.includes(c))) return undefined;
	if (match[2] === undefined) return { id: match[1] };
	const action = SCHEDULE_ACTIONS.find((a) => a === match[2]);
	return action ? { id: match[1], action } : undefined;
}

export const MAX_SCHEDULE_NAME = 60;
export const MAX_SCHEDULE_ABOUT = 500;
export const MAX_SCHEDULE_PLACE = 80;
/** Games one game may offer ("you don't always know what will be played", Trevor). */
export const MAX_SCHEDULE_GAMES = 6;
/** Groups one game may show in. */
export const MAX_SCHEDULE_GROUPS = 20;
export const MIN_SCHEDULE_SEATS = 3;
export const MAX_SCHEDULE_SEATS = 30;
/** Co-hosts one game may have (plan M240). */
export const MAX_SCHEDULE_COHOSTS = 5;

/** The answers that hold no seat (plan M240); going is its own list, as it takes one. */
export const SCHEDULE_ANSWERS = ['maybe', 'declined'] as const;
export type ScheduleAnswer = (typeof SCHEDULE_ANSWERS)[number];

/** People who may wait for a seat in one full game (plan M171). */
export const MAX_SCHEDULE_WAITING = 30;
/** How far ahead a game may be set. */
export const SCHEDULE_DAYS_AHEAD = 60;
/** Upcoming games one account may have posted at once. */
export const MAX_POSTED_GAMES = 20;

/** A game is over this long after it starts: it leaves every list, or moves to its next date. */
export const SCHEDULE_OVER_AFTER_MS = 6 * 60 * 60 * 1000;
/** Someone with the game's page open within this long is here now. */
export const SCHEDULE_HERE_MS = 90 * 1000;
/** From this long before it starts, the page says who is here. */
export const SCHEDULE_HERE_FROM_MS = 30 * 60 * 1000;
/** Two games starting closer together than this clash (plan M242). */
export const SCHEDULE_CLASH_MS = 3 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A cancelled game says so to the people who were going for this long, at most until it is over. */
export const SCHEDULE_CANCELLED_MS = 7 * DAY_MS;

/** When a person may be reminded, in minutes before the start (plan M171); 0 is never. */
export const SCHEDULE_REMINDERS = [0, 15, 60, 1440] as const;
export type ScheduleReminder = (typeof SCHEDULE_REMINDERS)[number];
const MINUTE_MS = 60 * 1000;

/** One person's reminder: how long before, and the start they were last reminded of. */
export interface ReminderRow {
	id: string;
	minutes: number;
	sent: number | null;
}

/** Whether `row`'s moment for a game starting at `at` has come and it wasn't reminded yet. */
export function reminderDue(row: ReminderRow, at: number, now: number): boolean {
	return row.sent !== at && now >= at - row.minutes * MINUTE_MS && now < at;
}

/** Whether a reminder this long before a start at `at` is still ahead. */
export const reminderAhead = (minutes: number, at: number, now: number) =>
	now < at - minutes * MINUTE_MS;

/**
 * When the next of these reminders is due: undefined with none left. A game that repeats looks
 * again once this date is over, as whoever is still going then (its host) is reminded each time.
 */
export function nextReminder(
	rows: ReminderRow[],
	at: number,
	repeats: ScheduleRepeat,
	now: number
): number | undefined {
	const left = rows
		.filter((row) => row.sent !== at && now < at)
		.map((row) => Math.max(now, at - row.minutes * MINUTE_MS));
	if (left.length) return Math.min(...left);
	return rows.length && repeats !== 'never' ? at + SCHEDULE_OVER_AFTER_MS : undefined;
}

export const SCHEDULE_REPEATS = ['never', 'week', 'fortnight'] as const;
export type ScheduleRepeat = (typeof SCHEDULE_REPEATS)[number];
const REPEAT_MS: Record<ScheduleRepeat, number> = {
	never: 0,
	week: 7 * DAY_MS,
	fortnight: 14 * DAY_MS
};

export const SCHEDULE_LOCATIONS = ['online', 'person'] as const;
export type ScheduleLocation = (typeof SCHEDULE_LOCATIONS)[number];

/** Visibility: Public, or a group's code. Neither: only its link. */
export const PUBLIC_VISIBILITY = 'public';

/** What the poster writes; the server keeps it as sent once checked. */
export interface ScheduleDraft {
	name: string;
	/** The games that may be played: ids of the app's games, one at least. */
	games: string[];
	/** Who hosts: the poster, or someone still needed. */
	host: 'me' | 'needed';
	about: string;
	tags: PublicTag[];
	/** Who it is for, as public games say it. */
	players: PublicPlayers;
	/** When it starts (ms since the epoch). */
	at: number;
	repeats: ScheduleRepeat;
	seats: number;
	location: ScheduleLocation;
	/** Where in person; empty online. */
	place: string;
	/** `PUBLIC_VISIBILITY` and the group codes it shows in. */
	visibility: string[];
	/**
	 * The poster's time zone (IANA), which the link's preview gives the start in: a chat app
	 * shows everyone the same picture of a link, so it can't be in each reader's own.
	 */
	zone?: string;
}

const GAME_ID = /^[a-z0-9-]{1,40}$/;
const GROUP_CODE = /^[A-Z0-9]{8}$/;

function text(value: unknown, max: number): string | undefined {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	return trimmed.length <= max ? trimmed : undefined;
}

/** A time zone this server can write a time in; undefined for anything else. */
export function timeZone(value: unknown): string | undefined {
	if (typeof value !== 'string' || value.length > 64) return undefined;
	try {
		return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone;
	} catch {
		return undefined;
	}
}

/**
 * What a person writes in a draft, for the check of stopped words. The rest is ids and codes, and
 * a group's code is made of random letters that can spell anything.
 */
export function draftWords(value: unknown): unknown[] {
	const { name, about, place } = (value ?? {}) as Record<string, unknown>;
	return [name, about, place];
}

/** A draft as a device sent it, checked against `now`; undefined when anything is wrong. */
export function parseDraft(value: unknown, now: number): ScheduleDraft | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const v = value as Record<string, unknown>;
	const name = text(v.name, MAX_SCHEDULE_NAME);
	const about = text(v.about, MAX_SCHEDULE_ABOUT);
	const place = text(v.place, MAX_SCHEDULE_PLACE);
	if (!name || about === undefined || place === undefined) return undefined;
	if (!Array.isArray(v.games) || !v.games.length || v.games.length > MAX_SCHEDULE_GAMES) {
		return undefined;
	}
	if (!v.games.every((g) => typeof g === 'string' && GAME_ID.test(g))) return undefined;
	const games = [...new Set(v.games as string[])];
	if (v.host !== 'me' && v.host !== 'needed') return undefined;
	const tags = parseTags(v.tags);
	const players = parsePlayers(v.players);
	if (!tags || !players) return undefined;
	const at = v.at;
	if (typeof at !== 'number' || !Number.isInteger(at)) return undefined;
	if (at < now - SCHEDULE_OVER_AFTER_MS || at > now + (SCHEDULE_DAYS_AHEAD + 1) * DAY_MS) {
		return undefined;
	}
	const repeats = SCHEDULE_REPEATS.find((r) => r === v.repeats);
	const location = SCHEDULE_LOCATIONS.find((l) => l === v.location);
	if (!repeats || !location) return undefined;
	const seats = v.seats;
	if (
		typeof seats !== 'number' ||
		!Number.isInteger(seats) ||
		seats < MIN_SCHEDULE_SEATS ||
		seats > MAX_SCHEDULE_SEATS
	) {
		return undefined;
	}
	if (!Array.isArray(v.visibility) || v.visibility.length > MAX_SCHEDULE_GROUPS + 1) {
		return undefined;
	}
	if (
		!v.visibility.every(
			(s) => s === PUBLIC_VISIBILITY || (typeof s === 'string' && GROUP_CODE.test(s))
		)
	) {
		return undefined;
	}
	const visibility = [...new Set(v.visibility as string[])];
	const zone = timeZone(v.zone);
	return {
		name,
		games,
		host: v.host,
		about,
		tags,
		players,
		at,
		repeats,
		seats,
		location,
		place: location === 'online' ? '' : place,
		visibility,
		...(zone ? { zone } : {})
	};
}

/**
 * The start of the game's current date at `now`: `at` while it isn't over, else, for a game that
 * repeats, its next date that isn't over; undefined for a game that is over and doesn't repeat.
 */
export function currentStart(at: number, repeats: ScheduleRepeat, now: number): number | undefined {
	if (now < at + SCHEDULE_OVER_AFTER_MS) return at;
	const step = REPEAT_MS[repeats];
	if (!step) return undefined;
	const passed = Math.floor((now - SCHEDULE_OVER_AFTER_MS - at) / step) + 1;
	return at + passed * step;
}

/** Whether someone last seen at `seen` counts as here at `now`, for a game starting at `at`. */
export function isHere(seen: number | undefined, at: number, now: number): boolean {
	return seen !== undefined && now >= at - SCHEDULE_HERE_FROM_MS && now - seen <= SCHEDULE_HERE_MS;
}

/** An account as a game names it. */
export interface ScheduleAccount {
	id: string;
	username: string | null;
	icon: string | null;
}

/** One person going, and whether they have the page open now. */
export interface SchedulePerson extends ScheduleAccount {
	here: boolean;
	/** Its poster showed them the place: told to the poster alone, where they pick. */
	seesPlace?: true;
}

/** The viewer's part in a game; `waiting` for a seat in a full one (plan M171). */
export type ScheduleRole = 'host' | 'going' | 'waiting' | ScheduleAnswer | 'not' | 'signed-out';

/** One scheduled game, as a list row shows it. */
export interface ScheduleSummary {
	id: string;
	name: string;
	games: string[];
	/** This date's start. */
	at: number;
	host: ScheduleAccount | null;
	going: number;
	seats: number;
	/** Whether the host has opened the game's room. */
	open: boolean;
	role: ScheduleRole;
	/** Its poster cancelled it: shown a while to those who were going, who lose it after. */
	cancelled?: true;
	/** The viewer's reminder, in minutes before the start; 0 for none. */
	remind: ScheduleReminder;
	/** How many friends are going (plan M242), in a list, for a viewer who may see who is. */
	friends?: number;
	/** In a list: where it shows, as far as this viewer may know. Neither for one only its link opens. */
	shownIn?: ScheduleShownIn;
	tags?: PublicTag[];
	players?: PublicPlayers;
}

/** Where a game in a list shows. */
export interface ScheduleShownIn {
	public?: true;
	/** The names of the groups it shows in that the viewer is a member of. */
	groups?: string[];
}

/**
 * The game among the viewer's own that a seat in `game` would clash with (plan M242): one they
 * host or go to, starting close to it. None for a game they already host or go to.
 */
export function clashingGame(
	game: Pick<ScheduleSummary, 'id' | 'at' | 'role'>,
	mine: readonly ScheduleSummary[]
): ScheduleSummary | undefined {
	if (game.role === 'going' || game.role === 'host') return undefined;
	return mine.find(
		(other) =>
			other.id !== game.id &&
			!other.cancelled &&
			(other.role === 'going' || other.role === 'host') &&
			Math.abs(other.at - game.at) < SCHEDULE_CLASH_MS
	);
}

/** One scheduled game's page. */
export interface ScheduleView extends ScheduleSummary {
	about: string;
	tags: PublicTag[];
	players: PublicPlayers;
	repeats: ScheduleRepeat;
	location: ScheduleLocation;
	/** Empty online, and for a viewer who isn't told it (`placeHidden`). */
	place: string;
	/** It has a place, which this viewer isn't told. */
	placeHidden?: true;
	/** Its poster picks who going sees the place; without this, everyone going does. */
	picksPlace?: true;
	public: boolean;
	/** The groups it shows in, by name; codes only for the one who posted it. */
	groups: { name: string; code?: string }[];
	postedBy: ScheduleAccount;
	/** Whether the viewer posted it, so may edit or cancel it. */
	mine: boolean;
	/** Its cover picture's hash (`scheduleCoverPath`): for others, only one that passed the check. */
	cover?: string;
	/** For its poster: nobody else sees the cover until the picture check passes it. */
	coverHeld?: true;
	/** The viewer is an admin, so may take the cover out. */
	admin?: true;
	people: SchedulePerson[];
	/** Those who answered Maybe (plan M240). */
	maybe: ScheduleAccount[];
	/** Those who can't go: only for its host, poster and co-hosts. */
	declined?: ScheduleAccount[];
	/** The accounts among those going that are co-hosts. */
	cohosts: ScheduleAccount[];
	/** Whether the viewer is a co-host, so may edit and open it. */
	cohost: boolean;
	/** The people waiting for a seat, first come first. */
	waiting: ScheduleAccount[];
	/** This viewer isn't told who is going or waiting: both lists are empty, `going` still counts. */
	peopleHidden?: true;
	/** The viewer's place among them, from 1. */
	waitingPlace?: number;
	/** The room's code once the host opened it, for the people going and the host. */
	room?: string;
}

/** A list of games, soonest first. */
export interface ScheduleList {
	games: ScheduleSummary[];
}

/** What changing a game answers. */
export type ScheduleChange =
	| { ok: true; id: string }
	| {
			ok: false;
			reason:
				| 'invalid'
				| 'limit'
				| 'cohosts'
				| 'full'
				| 'not-found'
				| 'taken'
				| 'not-member'
				| 'age'
				| 'suspended';
	  };

/** The draft of a game for its edit form. */
export function draftOf(view: ScheduleView): ScheduleDraft {
	return {
		name: view.name,
		games: [...view.games],
		host: view.host?.id === view.postedBy.id ? 'me' : 'needed',
		about: view.about,
		tags: [...view.tags],
		players: view.players,
		at: view.at,
		repeats: view.repeats,
		seats: view.seats,
		location: view.location,
		place: view.place,
		visibility: [
			...(view.public ? [PUBLIC_VISIBILITY] : []),
			...view.groups.flatMap((g) => (g.code ? [g.code] : []))
		]
	};
}
