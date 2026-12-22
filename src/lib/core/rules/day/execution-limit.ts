/**
 * How many executions today may have: the game's own limit (`nominations.executionsPerDay`) and
 * the ones a reminder adds (the `extraExecutions` part: Ultimate Werewolf's Trouble Maker).
 */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import type { Game, SeatId } from '#lib/core/model/types.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

/** Executions today's reminders add to the usual limit. */
export function extraExecutions(game: Game, characters: CharacterLookup): number {
	let extra = 0;
	for (const seatId of game.seating)
		for (const r of game.seats[seatId].reminders) {
			const rule = rulesFor(game, r.characterId, characters)?.extraExecutions;
			if (rule?.token === r.label) extra += rule.count;
		}
	return extra;
}

/** How many executions today may have, or undefined in a game with no limit. */
export function executionsAllowed(game: Game, characters: CharacterLookup): number | undefined {
	const usual = rulesetOf(game.script).nominations.executionsPerDay;
	return usual === undefined ? undefined : usual + extraExecutions(game, characters);
}

/** Today's executions so far, a player's or the Storyteller's. */
export function executionsToday(game: Game): number {
	return game.today.entries.filter(
		(e) => e.kind === 'execution' || e.kind === 'storyteller-execution'
	).length;
}

/**
 * Whether a day a reminder gives more executions than usual still owes one, with `more` counted
 * as made. False on any other day: an execution is never owed, only allowed.
 */
export function executionOwed(game: Game, characters: CharacterLookup, more = 0): boolean {
	const allowed = executionsAllowed(game, characters);
	if (allowed === undefined || extraExecutions(game, characters) === 0) return false;
	return executionsToday(game) + more < allowed;
}

/** Whether today still owes an execution once `seatId` is executed, if they aren't already. */
export function anotherExecutionDue(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): boolean {
	const logged = game.today.entries.some((e) => e.kind === 'execution' && e.seatId === seatId);
	return executionOwed(game, characters, logged ? 0 : 1);
}
