/**
 * Public games (online play, lobbies step 1; Trevor 2026-12-17): a Storyteller lists their
 * room so strangers can find it, and anyone can browse the list. The room keeps its listing;
 * the list asks each listed room what it holds now, so seats and the game's state are never out
 * of date (Trevor, 2026-12-17: "seats should be able to change whenever from within the app").
 */
import type { Script } from '#lib/core/data/index.ts';
import type { StorytellerRating } from '#lib/core/feedback/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { GamePhase } from '#lib/core/rules/game-phase.ts';
import { parseJoinRulesText, type JoinRules } from '#lib/core/join-rules/join-rules.ts';
import { ownFilesOf, type OwnFile, type RoomScriptFile } from './own-files.ts';
import type { RoomNeed } from './room-needs.ts';
import type { ProfileLink } from '../profile/links.ts';
import type { RoomState } from './room.ts';

/** `GET` the list; `GET /<code>` one listed game; `GET /<code>/ping` times the trip to it. */
export const PUBLIC_GAMES_API = '/api/public-games';

/** Where one listed game is, and the round trip to time. */
export const publicGamePath = (code: string) => `${PUBLIC_GAMES_API}/${code}`;
export const publicGamePingPath = (code: string) => `${PUBLIC_GAMES_API}/${code}/ping`;

/** The room code in a listed game's path, and whether it is the ping; undefined otherwise. */
export function parsePublicGamePath(pathname: string): { code: string; ping: boolean } | undefined {
	const match = pathname.match(/^\/api\/public-games\/([0-9]{6})(\/ping)?$/);
	return match ? { code: match[1], ping: match[2] !== undefined } : undefined;
}

/** The tags a host may give a listing: a fixed set, so they read the same on every listing. */
export const PUBLIC_TAGS = ['beginners', 'experienced', 'teaching', 'casual', 'homebrew'] as const;
export type PublicTag = (typeof PUBLIC_TAGS)[number];

/**
 * The languages a listing may be in, by BCP 47 code; the app names each in its own words, so
 * people find rooms in their language (Trevor, 2026-12-23).
 */
export const PUBLIC_LANGUAGES = [
	'ar',
	'cs',
	'da',
	'de',
	'el',
	'en',
	'es',
	'fi',
	'fr',
	'he',
	'hi',
	'hu',
	'id',
	'it',
	'ja',
	'ko',
	'nb',
	'nl',
	'pl',
	'pt',
	'ro',
	'ru',
	'sv',
	'th',
	'tr',
	'uk',
	'vi',
	'zh'
] as const;
export type PublicLanguage = (typeof PUBLIC_LANGUAGES)[number];

export const MAX_LISTING_NAME = 60;
export const MAX_LISTING_DESCRIPTION = 400;
/** A listed start time is at most a week ahead. */
const MAX_START_AHEAD_MS = 7 * 24 * 60 * 60 * 1000;
/** A planned table, before the board has seats: New game's player count. */
const MIN_SEATS = 1;
const MAX_SEATS = 30;

/** What the Storyteller writes about their game for strangers. */
export interface PublicListing {
	name: string;
	/** Empty when the host wrote none. */
	description: string;
	tags: PublicTag[];
	language: PublicLanguage;
	/** Voice only, or voice and video. */
	talk: 'voice' | 'video';
	/** When the game starts (ms since the epoch); left out for "now". */
	startsAt?: number;
	/** The seats planned until the board publishes its own (New game's player count). */
	seats?: number;
	/**
	 * The rules a newcomer accepts before joining (core/join-rules; Trevor, 2026-12-18: "Also
	 * allow rules to be set for lobbies and public rooms"); the room stamps their time.
	 */
	rules?: JoinRules;
}

/** A listing as the Storyteller's device sent it, checked; undefined when anything is wrong. */
export function parseListing(value: unknown, now: number): PublicListing | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const v = value as Record<string, unknown>;
	const name = typeof v.name === 'string' ? v.name.trim() : '';
	if (!name || name.length > MAX_LISTING_NAME) return undefined;
	const description = typeof v.description === 'string' ? v.description.trim() : '';
	if (description.length > MAX_LISTING_DESCRIPTION) return undefined;
	if (!Array.isArray(v.tags) || !v.tags.every((t) => PUBLIC_TAGS.includes(t))) return undefined;
	const tags = PUBLIC_TAGS.filter((t) => (v.tags as unknown[]).includes(t));
	if (!PUBLIC_LANGUAGES.includes(v.language as PublicLanguage)) return undefined;
	if (v.talk !== 'voice' && v.talk !== 'video') return undefined;
	const listing: PublicListing = {
		name,
		description,
		tags,
		language: v.language as PublicLanguage,
		talk: v.talk
	};
	if (v.startsAt !== undefined) {
		const at = v.startsAt;
		if (typeof at !== 'number' || !Number.isFinite(at) || at > now + MAX_START_AHEAD_MS)
			return undefined;
		// A start time already passed reads as "now".
		if (at > now) listing.startsAt = Math.round(at);
	}
	if (v.seats !== undefined) {
		const seats = v.seats;
		if (!Number.isInteger(seats) || (seats as number) < MIN_SEATS || (seats as number) > MAX_SEATS)
			return undefined;
		listing.seats = seats as number;
	}
	if (v.rules !== undefined) {
		const rules = parseJoinRulesText(v.rules);
		if (!rules) return undefined;
		// Their time as kept, or now for rules just written; the room stamps them again.
		const at = (v.rules as { at?: unknown }).at;
		listing.rules = { ...rules, at: typeof at === 'number' && Number.isFinite(at) ? at : now };
	}
	return listing;
}

export type HostRating = Pick<StorytellerRating, 'rating' | 'players'>;

/** One listed game, as the list and its own page show it. */
export interface PublicGame {
	code: string;
	listing: PublicListing;
	/** The game it plays (a ruleset id) and that game's word for its host. */
	game: { id: string; name: string; host: string };
	/** The script's name, once the Storyteller's device has sent it. */
	script?: string;
	/** The host's username, for their profile page; left out when their account has none. */
	host?: string;
	/** The host's Storyteller rating, while they share one and enough players gave it. */
	hostRating?: HostRating;
	/**
	 * The host's links, when they show them to everyone: only on the game's own page, asked of
	 * their account each time, so one taken off is gone.
	 */
	hostLinks?: ProfileLink[];
	/** Each seat in order, by its player's name; null (it goes as JSON) for an open seat. */
	seats: (string | null)[];
	/** The game's phase once it has begun; left out before the first night. */
	playing?: GamePhase;
	/** The country the room was opened from (ISO 3166 code), to judge the trip to it. */
	country?: string;
	/** The Workshop items the game uses, at its versions (room-needs.ts); left out for none. */
	needs?: RoomNeed[];
	/**
	 * The Storyteller's own files the game offers that aren't on the Workshop, which a player
	 * trusts or not when joining (Trevor, 2026-12-18); left out for none.
	 */
	own?: OwnFile[];
}

/** What a listed room says of itself besides its state. */
export interface PublicGameFacts {
	host?: string;
	hostRating?: HostRating;
	country?: string;
	/** The script's file as the room keeps it (own-files.ts). */
	scriptFile?: RoomScriptFile;
}

export function publicGame(
	code: string,
	room: RoomState,
	script: Script | undefined,
	listing: PublicListing,
	facts: PublicGameFacts
): PublicGame {
	const ruleset = rulesetOf(script);
	const game: PublicGame = {
		code,
		listing,
		game: { id: ruleset.id, name: ruleset.name, host: ruleset.terms.host },
		seats: tableSeats(room, listing)
	};
	if (script?.meta?.name) game.script = script.meta.name;
	if (facts.host) game.host = facts.host;
	if (facts.hostRating) game.hostRating = facts.hostRating;
	if (facts.country) game.country = facts.country;
	if (room.needs?.length) game.needs = room.needs;
	const own = ownFilesOf(
		room.art,
		{ name: script?.meta?.name, file: facts.scriptFile },
		room.needs,
		room.soundPacks
	);
	if (own.length) game.own = own;
	const phase = room.public?.corner?.phase;
	if (phase && phase.kind !== 'setup') game.playing = phase;
	return game;
}

/** The board's seats once it has published them, else the planned count, all open. */
function tableSeats(room: RoomState, listing: PublicListing): (string | null)[] {
	const seats = room.public?.seats;
	if (!seats?.length) return Array.from({ length: listing.seats ?? 0 }, () => null);
	return seats.map((seat) => {
		const member = room.members.find((m) => m.seatId === seat.seatId);
		return member ? (seat.playerName ?? member.name ?? '') : null;
	});
}

export const seatedCount = (game: PublicGame) => game.seats.filter((s) => s !== null).length;

/** A free seat to take: one is open and the game hasn't begun. */
export const hasFreeSeat = (game: PublicGame) =>
	game.playing === undefined && seatedCount(game) < game.seats.length;

export interface PublicGameFilter {
	search?: string;
	/** A ruleset id; left out for every game. */
	game?: string;
	language?: PublicLanguage;
	freeSeat?: boolean;
	tags?: readonly PublicTag[];
}

/** The games a filter keeps; search looks in the name, code, script, host and description. */
export function filterPublicGames(
	games: readonly PublicGame[],
	filter: PublicGameFilter
): PublicGame[] {
	const words = (filter.search ?? '').toLowerCase().split(/\s+/).filter(Boolean);
	return games.filter((g) => {
		if (filter.game && g.game.id !== filter.game) return false;
		if (filter.language && g.listing.language !== filter.language) return false;
		if (filter.freeSeat && !hasFreeSeat(g)) return false;
		if (filter.tags?.some((t) => !g.listing.tags.includes(t))) return false;
		const text = [g.listing.name, g.code, g.script, g.host, g.listing.description, g.game.name]
			.join(' ')
			.toLowerCase();
		return words.every((w) => text.includes(w));
	});
}

/** Games yet to begin first, soonest start first; games in play after them. */
export function sortPublicGames(games: readonly PublicGame[], now: number): PublicGame[] {
	const start = (g: PublicGame) =>
		g.playing ? Number.POSITIVE_INFINITY : (g.listing.startsAt ?? now);
	return [...games].sort((a, b) => start(a) - start(b) || a.code.localeCompare(b.code));
}

export interface PublicGameList {
	games: PublicGame[];
}
