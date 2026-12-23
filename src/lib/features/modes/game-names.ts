/**
 * The games this device has, for the drop-downs that choose one, and what a game is called
 * wherever only its id is known (History, a room vote, a Workshop item): the app's own, then
 * the Library's, then one that moved to the Workshop and isn't on this device.
 */
import { ALL_RULESETS, rulesetById } from '#lib/core/data/ruleset/index.ts';
import { libraryGames, movedGame, movedTo } from '#lib/core/data/ruleset/moved-games.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { customGames } from './custom-games.svelte.ts';
import { tableGame } from './table-games.ts';

/** Every game on the board this device has: the app's own, then the Library's. */
export const boardGames = (): Ruleset[] => [
	...ALL_RULESETS,
	...libraryGames().map((game) => game.ruleset)
];

/** Those games as a drop-down's options. */
export const boardGameOptions = (): { value: string; label: string }[] =>
	boardGames().map((game) => ({ value: game.id, label: game.name }));

/** The game's name; undefined for one this device has never heard of. */
export const knownGameName = (id: string): string | undefined =>
	rulesetById(id)?.name ??
	tableGame(id)?.name ??
	customGames.all.find((g) => g.id === id)?.name ??
	(movedGame(id) ?? movedTo(id))?.name;
