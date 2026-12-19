/**
 * Which character type plays the part character rules call the Demon: the one whose kill is
 * the game's night kill (`nightKill` in its game file's `types`). Clocktower's Demon,
 * Werewolf's Werewolves and Mafia's Mafiosi; a game that marks none has no such type.
 */
import { isNightKillType } from '#lib/core/data/ruleset/ports.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { CharacterType } from '#lib/core/data/types.ts';
import type { Game } from '#lib/core/model/types.ts';

/** Whether `type` is the game's Demon type, its night killers (`nightKill`). */
export function isDemonType(game: Pick<Game, 'script'>, type: CharacterType | undefined): boolean {
	return isNightKillType(rulesetOf(game.script), type);
}
