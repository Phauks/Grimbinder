import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { demonBluffs } from '#lib/core/modes/index.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import { demonsLearnBluffs } from '#lib/features/bluffs/bluffs.ts';
import { gameModeOf } from './game-mode.ts';

/**
 * How many bluffs the game's Demon learns, 0 to 3 (Trevor, 2026-12-23): the mode's own number
 * (0 in Sushi Buffet and Whale Buffet), else the game's; 0 too where no Demon gets evil info
 * (Werewolf, Trevor 2026-12-17). For the Demon info step, the bluffs sheet and Character
 * selection.
 */
export function gameBluffs(game: Game, characters: CharacterLookup): number {
	const count = demonBluffs(gameModeOf(game), rulesetOf(game.script));
	return count > 0 && demonsLearnBluffs(game, characters) ? count : 0;
}
