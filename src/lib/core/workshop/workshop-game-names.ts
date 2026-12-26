/**
 * The character names of the Workshop's games, for a scanned sheet none of the device's games
 * fits (Trevor, 2026-12-26: "Build it, app finds the game"). The app asks for every game's and
 * compares them itself, so nothing read off the sheet is sent.
 */
import { tableKindOf } from '#lib/core/data/ruleset/table-kinds.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { WORKSHOP_API } from './workshop.ts';

export const WORKSHOP_GAME_NAMES_API = `${WORKSHOP_API}/game-names`;

/** The most games listed, the most downloaded first. */
export const MAX_NAMED_GAMES = 200;
/** The most names one game lists, and each name's length. */
const MAX_NAMES = 600;
const MAX_NAME_CHARS = 60;

/** One listed game on the board and who is in it. */
export interface WorkshopGameNames {
	/** Its Workshop item. */
	item: string;
	/** Its file's id, which the Library knows it by. */
	game: string;
	name: string;
	characters: string[];
}

export interface WorkshopGameNamesList {
	games: WorkshopGameNames[];
}

/**
 * A game file's id and character names; none for a game with no script to scan: one with no
 * characters, or played on a screen of its own.
 */
export function gameFileNames(
	file: unknown
): Pick<WorkshopGameNames, 'game' | 'characters'> | undefined {
	if (!isObject(file) || typeof file.id !== 'string' || !Array.isArray(file.characters)) {
		return undefined;
	}
	if (tableKindOf(file.game) !== undefined) return undefined;
	const characters = file.characters
		.flatMap((c) => (isObject(c) && typeof c.name === 'string' ? [c.name] : []))
		.slice(0, MAX_NAMES)
		.map((name) => name.slice(0, MAX_NAME_CHARS));
	return characters.length ? { game: file.id, characters } : undefined;
}
