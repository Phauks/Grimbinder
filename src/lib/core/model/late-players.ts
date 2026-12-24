/**
 * How a game treats its late players (the `latePlayers` part, Trevor, 2026-12-24): those with a
 * character of the type that joins (Clocktower's Travellers), or, in a game that gives them
 * ordinary characters, those seated once the game had started.
 */
import type { CharacterLookup } from './characters.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { isTraveller, typeJoins } from './selectors.ts';
import type { Game, Seat, SeatId } from './types.ts';

const rules = (game: Pick<Game, 'script'>) => rulesetOf(game.script).latePlayers;

/** Whether the seat's player is a late player, by their character or by when they sat down. */
export function isLatePlayer(game: Game, seatId: SeatId, characters: CharacterLookup): boolean {
	return (
		isTraveller(game, seatId, characters) ||
		(rules(game).character === 'as-dealt' && game.seats[seatId]?.late === true)
	);
}

/** Whether the town exiles this player rather than voting on them as on anyone. */
export function isExiled(game: Game, seatId: SeatId, characters: CharacterLookup): boolean {
	return rules(game).removed === 'exile' && isLatePlayer(game, seatId, characters);
}

/** Whether this player counts among the living when a team wins at few alive. */
export function countsWhenFewLive(
	game: Game,
	seatId: SeatId,
	characters: CharacterLookup
): boolean {
	return rules(game).counted || !isLatePlayer(game, seatId, characters);
}

/** Whether the host picks the team of a player in `seat` given a character of `type`. */
export function hostPicksTeam(
	game: Pick<Game, 'script'>,
	seat: Pick<Seat, 'late'> | undefined,
	type: string | undefined
): boolean {
	const { team, character } = rules(game);
	return team === 'host' && (typeJoins(game, type) || (character === 'as-dealt' && !!seat?.late));
}

/** Whether the town sees the character of a late player with a character of `type`. */
export function townSeesLate(
	game: Pick<Game, 'script'>,
	seat: Pick<Seat, 'late'>,
	type: string | undefined
): boolean {
	const { known, character } = rules(game);
	return known && (typeJoins(game, type) || (character === 'as-dealt' && !!seat.late));
}
