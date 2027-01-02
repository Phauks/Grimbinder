/**
 * What the viewer panel on a Twitch channel shows (plan M227; Trevor, 2026-12-31: "Everything, with
 * the viewer panel"). The streamer's own device sends it to Twitch, which passes it on to everyone
 * watching, so viewers never ask our server for anything. It holds no more than the stream's page
 * shows, with every word already in the streamer's language. The panel itself is programs/twitch-panel.
 */
import { packJson, TooLargeError, unpackJson } from '../codes/deflate.ts';
import type { TypeTone } from '../data/character-type.ts';

/** Twitch takes 5 KB at most, for a message and for what it keeps for whoever comes later. */
const LARGEST = 5000;
const LARGEST_OPEN = 200_000;
/**
 * The panel hides a game it hasn't heard of for this long: a streamer's device that just goes away
 * never says it is over. One that streams on says so again this often, whether or not it changed.
 */
export const PANEL_STALE_MS = 15 * 60 * 1000;
export const PANEL_RENEW_MS = 5 * 60 * 1000;

export interface PanelSeat {
	number: number;
	/** Only of a person who said yes to being streamed. */
	name?: string;
	dead?: true;
	/** The share of chat's guesses, from 0 to 100, while the streamer shows them. */
	share?: number;
}

export interface PanelVote {
	/** The nominated seat's number. */
	seat: number;
	/** "Day 2" */
	when: string;
	votes?: number;
	needed?: number;
}

export interface PanelCharacter {
	name: string;
	ability?: string;
	tone?: TypeTone;
	/** The path of its picture on the app's own site, which the panel has a copy of. */
	icon?: string;
}

export interface PanelGame {
	/** When it was sent; 0 for none, once a stream is over. */
	at: number;
	/** "Night 2" */
	phase?: string;
	/** The name of a game played without a board, which has players but no script or nominations. */
	party?: string;
	seats: PanelSeat[];
	/** The latest first. */
	votes: PanelVote[];
	/** "Who's evil?", while chat's guesses are shown. */
	guess?: string;
	script?: { name: string; characters: PanelCharacter[] };
}

/** The game as text for Twitch: pictures go first, then abilities, when a script is too long. */
export async function packPanel(game: PanelGame): Promise<string> {
	const { script, ...rest } = game;
	const withCharacters = (change: (c: PanelCharacter) => PanelCharacter): PanelGame =>
		script ? { ...rest, script: { ...script, characters: script.characters.map(change) } } : rest;
	const tries = [
		game,
		withCharacters((character) => ({ ...character, icon: undefined })),
		withCharacters((character) => ({ ...character, icon: undefined, ability: undefined }))
	];
	for (const each of tries) {
		// In base64url, 3 bytes are 4 letters.
		const packed = await packJson(each, (LARGEST * 3) / 4).catch((error: unknown) => {
			if (error instanceof TooLargeError) return undefined;
			throw error;
		});
		if (packed) return packed;
	}
	return packJson(rest, (LARGEST * 3) / 4);
}

const TONES: Record<TypeTone, true> = {
	good: true,
	evil: true,
	'team-purple': true,
	'team-amber': true,
	'team-green': true,
	'team-teal': true,
	traveller: true,
	fabled: true,
	loric: true
};

type Raw = Record<string, unknown>;
const words = (raw: unknown, longest: number): string | undefined =>
	typeof raw === 'string' && raw ? raw.slice(0, longest) : undefined;
const count = (raw: unknown): number | undefined =>
	typeof raw === 'number' && Number.isInteger(raw) && Math.abs(raw) < 1000 ? raw : undefined;
const list = (raw: unknown, longest: number): Raw[] =>
	Array.isArray(raw)
		? raw.slice(0, longest).filter((one): one is Raw => typeof one === 'object' && one !== null)
		: [];
/** Leaves out what wasn't there. */
const given = <T extends object>(from: { [K in keyof T]: T[K] | undefined }): T =>
	Object.fromEntries(Object.entries(from).filter(([, value]) => value !== undefined)) as T;

/** Checked part by part: what arrives through Twitch is drawn on its pages. */
function parsePanel(raw: unknown): PanelGame | undefined {
	const game = (raw ?? {}) as Raw;
	if (typeof game.at !== 'number') return undefined;
	const script = (game.script ?? undefined) as Raw | undefined;
	return given<PanelGame>({
		at: game.at,
		phase: words(game.phase, 40),
		party: words(game.party, 80),
		guess: words(game.guess, 60),
		seats: list(game.seats, 40).flatMap((seat) => {
			const number = count(seat.number);
			if (number === undefined) return [];
			return given<PanelSeat>({
				number,
				name: words(seat.name, 60),
				dead: seat.dead === true || undefined,
				share: count(seat.share)
			});
		}),
		votes: list(game.votes, 60).flatMap((vote) => {
			const seat = count(vote.seat);
			if (seat === undefined) return [];
			return given<PanelVote>({
				seat,
				when: words(vote.when, 40) ?? '',
				votes: count(vote.votes),
				needed: count(vote.needed)
			});
		}),
		script: script && {
			name: words(script.name, 120) ?? '',
			characters: list(script.characters, 80).flatMap((character) => {
				const name = words(character.name, 80);
				if (!name) return [];
				const { tone, icon } = character;
				return given<PanelCharacter>({
					name,
					ability: words(character.ability, 600),
					tone: typeof tone === 'string' && tone in TONES ? (tone as TypeTone) : undefined,
					icon: typeof icon === 'string' && isPanelIcon(icon) ? icon : undefined
				});
			})
		}
	});
}

const PANEL_ICON = /^\/data\/(icons\/[\w-]+\/[\w-]+\.(?:svg|webp|png))$/;
/** A picture the panel has: one of the app's own, by its path. */
export const isPanelIcon = (path: string): boolean => PANEL_ICON.test(path);
/** The panel's own copy of it, so that a viewer's device never asks our server for one. */
export const panelIconFile = (path: string): string => path.replace(PANEL_ICON, './$1');

/** The game in what Twitch passed on; `undefined` when there is none. */
export async function readPanel(text: string | undefined): Promise<PanelGame | undefined> {
	if (!text) return undefined;
	try {
		const game = parsePanel(await unpackJson(text, LARGEST_OPEN));
		return game?.at ? game : undefined;
	} catch {
		return undefined;
	}
}
