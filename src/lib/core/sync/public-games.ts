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

/**
 * `GET` the few games there is room in now, for Home: an answer up to a minute old, as reading the
 * list asks every listed room.
 */
export const PUBLIC_GAMES_NOW_API = `${PUBLIC_GAMES_API}/now`;
/** How many of them there are at most. */
export const GAMES_NOW = 3;

/** Where one listed game is, and the round trip to time. */
export const publicGamePath = (code: string) => `${PUBLIC_GAMES_API}/${code}`;
export const publicGamePingPath = (code: string) => `${PUBLIC_GAMES_API}/${code}/ping`;

/** The room code in a listed game's path, and whether it is the ping; undefined otherwise. */
export function parsePublicGamePath(pathname: string): { code: string; ping: boolean } | undefined {
	const match = pathname.match(/^\/api\/public-games\/([0-9]{6})(\/ping)?$/);
	return match ? { code: match[1], ping: match[2] !== undefined } : undefined;
}

/**
 * The tags a host may give a listing or a scheduled game: a fixed set, so they read the same on
 * every listing and in every language (Trevor, 2026-12-23: "Follow recommendations", the tags
 * review). Who it is for is `players`, one choice; homebrew characters the room tells itself.
 */
export const PUBLIC_TAGS = [
	'teaching',
	'casual',
	'recorded',
	'new-storyteller',
	'lgbtq-friendly'
] as const;
export type PublicTag = (typeof PUBLIC_TAGS)[number];

/** Who a game is for: one choice, so a listing can't say both. */
export const PUBLIC_PLAYERS = ['new', 'everyone', 'experienced'] as const;
export type PublicPlayers = (typeof PUBLIC_PLAYERS)[number];

/** The tags a list row and its filter show: a slow game, who it is for, the host's tags, then homebrew. */
export type ShownTag = Exclude<PublicPlayers, 'everyone'> | PublicTag | 'slow' | 'homebrew';
export const SHOWN_TAGS: readonly ShownTag[] = [
	'slow',
	'new',
	'experienced',
	...PUBLIC_TAGS,
	'homebrew'
];

/** Tags as sent, in their fixed order; undefined when any is unknown. */
export function parseTags(value: unknown): PublicTag[] | undefined {
	if (!Array.isArray(value) || !value.every((t) => PUBLIC_TAGS.includes(t))) return undefined;
	return PUBLIC_TAGS.filter((t) => value.includes(t));
}

/** Who a game is for, as sent; Everyone when left out, undefined when unknown. */
export function parsePlayers(value: unknown): PublicPlayers | undefined {
	if (value === undefined) return 'everyone';
	return PUBLIC_PLAYERS.find((p) => p === value);
}

/**
 * Whether a newcomer agrees to being recorded or streamed before joining (Trevor, 2026-12-24:
 * "consent before joining"): the listing carries the Recorded or streamed tag.
 */
export const asksRecordingConsent = (listing: { readonly tags: readonly PublicTag[] }): boolean =>
	listing.tags.includes('recorded');

/** A kept record's tags that this build knows, in order; others read as none. */
export const knownTags = (tags: readonly unknown[]): PublicTag[] =>
	PUBLIC_TAGS.filter((t) => tags.includes(t));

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
	/** Who it is for (the tags review, 2026-12-23). */
	players: PublicPlayers;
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
	const tags = parseTags(v.tags);
	const players = parsePlayers(v.players);
	if (!tags || !players) return undefined;
	if (!PUBLIC_LANGUAGES.includes(v.language as PublicLanguage)) return undefined;
	if (v.talk !== 'voice' && v.talk !== 'video') return undefined;
	const listing: PublicListing = {
		name,
		description,
		tags,
		players,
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
	/**
	 * The game it plays, by its file's id, and that game's word for its host, which one the app runs
	 * has none of. Left out while the people in the room haven't chosen one (Trevor, 2027-01-02: a
	 * Room may be public before its game).
	 */
	game?: { id: string; name: string; host?: string };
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
	/** The room keeps out spectators (room-spectators.ts); left out when it welcomes them. */
	noSpectators?: true;
	/** Its script has homebrew characters; left out when every one is official. */
	homebrew?: true;
	/** Played slowly, by text (plan M198); left out at the usual pace. */
	slow?: true;
}

/** A game's tags as its row shows them: a slow game first, who it is for, the host's, then homebrew. */
export function shownTags(game: {
	listing: Pick<PublicListing, 'players' | 'tags'>;
	homebrew?: true;
	slow?: true;
}): ShownTag[] {
	const { players, tags } = game.listing;
	return [
		...(game.slow ? (['slow'] as const) : []),
		...(players === 'everyone' ? [] : [players]),
		...tags,
		...(game.homebrew ? (['homebrew'] as const) : [])
	];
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
	const plays = gameOf(room, script);
	const game: PublicGame = {
		code,
		// A room listed by an older build keeps its listing: what this one doesn't know reads as none.
		listing: { ...listing, tags: knownTags(listing.tags), players: listing.players ?? 'everyone' },
		...(plays ? { game: plays } : {}),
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
	if (room.noSpectators) game.noSpectators = true;
	if (script?.entries.some((e) => e.kind === 'custom')) game.homebrew = true;
	if (room.public?.slow) game.slow = true;
	return game;
}

/** What the room plays: a game the app runs, or its script's. None while people wait to choose. */
function gameOf(room: RoomState, script: Script | undefined): PublicGame['game'] {
	if (room.lobby?.open) return undefined;
	if (room.party) return { id: room.party.kind, name: room.party.file.name };
	const { id, name, terms } = rulesetOf(script);
	return { id, name, host: terms.host };
}

/**
 * The board's seats once it has published them, else the planned count, all open. A game the app
 * runs seats whoever is there when it starts, so it has none until then.
 */
function tableSeats(room: RoomState, listing: PublicListing): (string | null)[] {
	if (room.party && !room.lobby?.open)
		return (room.party.game?.members ?? []).map(
			(id) => room.members.find((m) => m.memberId === id)?.name ?? ''
		);
	const seats = room.public?.seats;
	if (!seats?.length) return Array.from({ length: listing.seats ?? 0 }, () => null);
	return seats.map((seat) => {
		const member = room.members.find((m) => m.seatId === seat.seatId);
		return member ? (seat.playerName ?? member.name ?? '') : null;
	});
}

export const seatedCount = (game: PublicGame) => game.seats.filter((s) => s !== null).length;

/** A free seat to take: the game hasn't begun, and one is open or there are no seats yet. */
export const hasFreeSeat = (game: PublicGame) =>
	game.playing === undefined && (game.seats.length === 0 || seatedCount(game) < game.seats.length);

/** How far ahead a game may start and still be on now. */
const SOON_MS = 60 * 60_000;

/** The first of the listed games with a seat to take that start within the hour, for Home. */
export const gamesNow = (games: readonly PublicGame[], now: number): PublicGame[] =>
	sortPublicGames(
		games.filter((g) => hasFreeSeat(g) && (g.listing.startsAt ?? now) <= now + SOON_MS),
		now
	).slice(0, GAMES_NOW);

export interface PublicGameFilter {
	search?: string;
	/** A ruleset id; left out for every game. */
	game?: string;
	language?: PublicLanguage;
	freeSeat?: boolean;
	/** Keeps a game with any of these, as every table filter does (DataTable). */
	tags?: readonly ShownTag[];
}

/**
 * The games a filter keeps; search looks in the name, code, script, host, description and, given
 * `tagText`, the tags in the reader's words.
 */
export function filterPublicGames(
	games: readonly PublicGame[],
	filter: PublicGameFilter,
	tagText: (tag: ShownTag) => string = () => ''
): PublicGame[] {
	const words = (filter.search ?? '').toLowerCase().split(/\s+/).filter(Boolean);
	return games.filter((g) => {
		if (filter.game && g.game?.id !== filter.game) return false;
		if (filter.language && g.listing.language !== filter.language) return false;
		if (filter.freeSeat && !hasFreeSeat(g)) return false;
		const tags = shownTags(g);
		if (filter.tags?.length && !filter.tags.some((t) => tags.includes(t))) return false;
		const text = [
			g.listing.name,
			g.code,
			g.script,
			g.host,
			g.listing.description,
			g.game?.name,
			...tags.map(tagText)
		]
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
