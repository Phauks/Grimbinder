/**
 * Games that aren't in the app but in the Library, as every game is becoming a Workshop item
 * (Trevor, 2026-12-23: "Werewolf and Mafia should not be built into the app", "All games are
 * workshop items"). The Library tells the rules which games it has, so a script, a saved game or
 * a builder can name one by id as it names one of the app's.
 *
 * Saved games, scripts and files made while the app still brought a game name it by its old id,
 * which stands for the Workshop's game once this device has it; until then the app says which
 * game is missing, and never plays another instead.
 */
import type { Ruleset } from './types.ts';

export interface MovedGame {
	name: string;
	/** The id of its Workshop file. */
	id: string;
	/** Its Workshop item, where it is downloaded. */
	item: string;
	/** The app runs it, so nobody rules on it; its item may be older than `WorkshopItem.byApp`. */
	byApp?: true;
}

const MOVED_GAMES: Readonly<Record<string, MovedGame>> = {
	werewolf: { name: 'Werewolf', id: 'wildheart-werewolf', item: '8jp6ct4jc3' },
	mafia: { name: 'Mafia', id: 'wildheart-mafia', item: 'vxv9ft6j8d' },
	'ultimate-werewolf': {
		name: 'Bar the Doors',
		id: 'wildheart-bar-the-doors',
		item: 'tryxuti8y4'
	},
	'crooked-council': {
		name: 'Crooked Council',
		id: 'wildheart-crooked-council',
		item: 'tbrf4zjv98',
		byApp: true
	},
	'dry-county': { name: 'Dry County', id: 'wildheart-dry-county', item: 'c625zuzzgf', byApp: true },
	imposter: { name: 'Imposter', id: 'wildheart-imposter', item: '8de87v88hc', byApp: true },
	'crossed-wires': {
		name: 'Crossed Wires',
		id: 'wildheart-crossed-wires',
		item: 'h9ye85zd6s',
		byApp: true
	},
	'fools-gold': {
		name: 'Fool’s Gold',
		id: 'wildheart-fools-gold',
		item: 'htd6frrpdx',
		byApp: true
	},
	'one-night': {
		name: 'Before Sunup',
		id: 'wildheart-before-sunup',
		item: 'q44s7z5hwf',
		byApp: true
	},
	'cheese-thief': {
		name: 'The Pie Thief',
		id: 'wildheart-pie-thief',
		item: 'jvhuftjwj4',
		byApp: true
	},
	insider: {
		name: 'Leading Question',
		id: 'wildheart-leading-question',
		item: '4cu2idegih',
		byApp: true
	},
	werewords: { name: 'Moonword', id: 'wildheart-moonword', item: 'rdi6ir2ikk', byApp: true },
	spyfall: { name: 'Out of Place', id: 'wildheart-out-of-place', item: 'iy4d2imahj', byApp: true },
	'heads-up': {
		name: 'Under Your Hat',
		id: 'wildheart-under-your-hat',
		item: 'ajgrt2qaew',
		byApp: true
	},
	'fake-artist': {
		name: 'Sketchy Character',
		id: 'wildheart-sketchy-character',
		item: 'g3fhwp7gf7',
		byApp: true
	},
	'two-rooms': { name: 'Two Cabins', id: 'wildheart-two-cabins', item: 'sm8a6t6kvz', byApp: true }
};

/** The Workshop's game that took this id's place, for an id the app once played. */
export function movedGame(id: string): MovedGame | undefined {
	return Object.hasOwn(MOVED_GAMES, id) ? MOVED_GAMES[id] : undefined;
}

/** A game that moved, by the id its Workshop file has. */
export const movedTo = (id: string): MovedGame | undefined =>
	Object.values(MOVED_GAMES).find((game) => game.id === id);

/** The id the app had a game under, by its Workshop item. */
export const movedItemId = (item: string): string | undefined =>
	Object.keys(MOVED_GAMES).find((id) => MOVED_GAMES[id].item === item);

/** A game that moved, by its Workshop item. */
export const movedItem = (item: string): MovedGame | undefined =>
	Object.values(MOVED_GAMES).find((game) => game.item === item);

/** A game's id today: its Workshop file's for one that moved, else the id itself. */
export const currentGameId = (id: string): string => movedGame(id)?.id ?? id;

/** A game on the board that the Library has. */
export interface LibraryGame {
	ruleset: Ruleset;
	/** Its characters, each as its scripts write it. */
	characters: readonly Readonly<Record<string, unknown>>[];
	/** The scripts it comes with, in TPI's format, each carrying the game. */
	scripts: readonly { id: string; json: readonly unknown[] }[];
	/** The one that comes with the app, whose characters every device already reads by id. */
	comesWithApp?: true;
}

let listGames: () => readonly LibraryGame[] = () => [];

/** Set by the Library (`custom-games.svelte.ts`): its games, each the same object every time. */
export function setLibraryGames(list: () => readonly LibraryGame[]): void {
	listGames = list;
}

/** Every game on the board that the Library has. */
export const libraryGames = (): readonly LibraryGame[] => listGames();

/** The Library's game with this id, or the one that took its place; none when it isn't there. */
export function libraryGame(id: string): LibraryGame | undefined {
	const now = currentGameId(id);
	return listGames().find((game) => game.ruleset.id === now);
}

/**
 * The game a script needs that this device doesn't have, by name: one that moved and isn't in
 * the Library. None for a script that carries its game.
 */
export function missingGame(
	meta: { game?: unknown; ruleset?: unknown } | undefined
): string | undefined {
	if (!meta || meta.game !== undefined || typeof meta.ruleset !== 'string') return undefined;
	return libraryGame(meta.ruleset) ? undefined : movedGame(meta.ruleset)?.name;
}
