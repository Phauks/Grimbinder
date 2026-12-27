/**
 * What a game is called wherever only its id is known (History, a room vote, a Workshop item):
 * the ones on this device, then one that moved to the Workshop, or that Workshop items are for,
 * and isn't here.
 */
import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { movedGame, movedTo } from '#lib/core/data/ruleset/moved-games.ts';
import { OTHER_MAKERS_GAMES } from '#lib/core/workshop/other-makers-games.ts';
import { customGames } from './custom-games.svelte.ts';
import { tableGame } from './table-games.ts';

/** The game's name; undefined for one this device has never heard of. */
export const knownGameName = (id: string): string | undefined =>
	rulesetById(id)?.name ??
	tableGame(id)?.name ??
	customGames.all.find((g) => g.id === id)?.name ??
	(id === FIRST_GAME.id
		? FIRST_GAME.name
		: ((movedGame(id) ?? movedTo(id))?.name ?? OTHER_MAKERS_GAMES.get(id)));
