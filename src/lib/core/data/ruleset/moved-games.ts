/**
 * Games the app once brought and are now Workshop items (Trevor, 2026-12-23: "Werewolf and Mafia
 * should not be built into the app", "All games are workshop items"). Saved games, scripts and
 * files made before then name one by its old id, which stands for the Workshop's game once this
 * device has it; until then the app says which game is missing, and never plays another instead.
 */
import type { Ruleset } from './types.ts';

export interface MovedGame {
	name: string;
	/** The id of its Workshop file. */
	id: string;
}

const MOVED_GAMES: Readonly<Record<string, MovedGame>> = {
	werewolf: { name: 'Werewolf', id: 'wildheart-werewolf' },
	mafia: { name: 'Mafia', id: 'wildheart-mafia' }
};

/** The Workshop's game that took this id's place, for an id the app once played. */
export function movedGame(id: string): MovedGame | undefined {
	return Object.hasOwn(MOVED_GAMES, id) ? MOVED_GAMES[id] : undefined;
}

/** A game's id today: its Workshop file's for one that moved, else the id itself. */
export const currentGameId = (id: string): string => movedGame(id)?.id ?? id;

let addedGame: (id: string) => Ruleset | undefined = () => undefined;

/** The Library tells the rules which games it has (`custom-games.svelte.ts`). */
export function setAddedGames(find: (id: string) => Ruleset | undefined): void {
	addedGame = find;
}

/** A game of the Library's, by its own id. */
export const libraryGame = (id: string): Ruleset | undefined => addedGame(id);

/** The game that took this id's place, when this device has it. */
export function movedRuleset(id: string): Ruleset | undefined {
	const moved = movedGame(id);
	return moved && addedGame(moved.id);
}

/**
 * The game a script needs that this device doesn't have, by name: one that moved and isn't in
 * the Library. None for a script that carries its game.
 */
export function missingGame(
	meta: { game?: unknown; ruleset?: unknown } | undefined
): string | undefined {
	if (!meta || meta.game !== undefined || typeof meta.ruleset !== 'string') return undefined;
	return movedRuleset(meta.ruleset) ? undefined : movedGame(meta.ruleset)?.name;
}
