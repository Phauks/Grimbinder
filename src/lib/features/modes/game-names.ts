/**
 * What a game is called, and its rules, wherever only its id is known (History, a room vote, a
 * Workshop item): the app's own games, then the Library's, then one that moved to the Workshop
 * and isn't on this device.
 */
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { movedGame } from '#lib/core/data/ruleset/moved-games.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { customGames, libraryRuleset } from './custom-games.svelte.ts';
import { tableGame } from './table-games.ts';

/** The rules of a game on the board, the app's own or the Library's. */
export const heldRuleset = (id: string): Ruleset | undefined =>
	rulesetById(id) ?? libraryRuleset(id);

/** The game's name; undefined for one this device has never heard of. */
export const knownGameName = (id: string): string | undefined =>
	rulesetById(id)?.name ??
	tableGame(id)?.name ??
	customGames.all.find((g) => g.id === id)?.name ??
	movedGame(id)?.name;
