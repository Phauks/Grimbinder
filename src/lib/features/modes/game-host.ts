/**
 * Who can run a game, as its file says (`parts/host.ts`): the one place New game and a room ask,
 * so no screen offers the app a game that needs a person (Trevor, 2026-12-22: "Clocktower could
 * not be run by an automatic storyteller, needs to be a choice per game").
 */
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import type { HostBy } from '#lib/core/data/ruleset/parts/host.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { tableGame } from './table-games.ts';

/**
 * Who can run the game `game`: a ruleset, or the id New game's Game drop-down names. A game with
 * a screen of its own (the word games, Crooked Council, One Night, Two Rooms) is run by the app; an
 * id the app doesn't know needs a person, as a game file that doesn't say does.
 */
export function gameHostBy(game: Pick<Ruleset, 'host'> | string | undefined): HostBy {
	if (typeof game === 'object') return game.host.by;
	if (game !== undefined && tableGame(game)) return 'app';
	return rulesetById(game ?? '')?.host.by ?? 'person';
}
