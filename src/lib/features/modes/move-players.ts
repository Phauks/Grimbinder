/** Makes the moves between towns that were planned (core/modes/town-moves.ts). */
import type { GameSession } from '#lib/core/engine/index.ts';
import { followStep, makeMoves, type MadeMoves, type PlannedMove } from '#lib/core/modes/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import type { TownMove } from '#lib/core/sync/room-game-towns.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';

/**
 * One change in each town's game. `tellRoom` says it to the room first, so that a player's device
 * is in the other town by the time either table is published without or with them.
 */
function make(
	towns: readonly OpenGame[],
	{ games, room }: MadeMoves,
	tellRoom?: (moves: TownMove[]) => void
): void {
	if (!games.length) return;
	tellRoom?.(room);
	for (const { town, command } of games) {
		const result = towns[town].run(command);
		if (!result.ok) reportError(new Error(result.error.message), { area: 'grimoire' });
	}
}

export function movePlayers(
	towns: readonly OpenGame[],
	moves: readonly PlannedMove[],
	tellRoom?: (moves: TownMove[]) => void
): void {
	const games = towns.map((town) => town.game);
	make(towns, makeMoves(games, moves), tellRoom);
}

/** What the other towns change as the game of `town` goes from `from` to `after` in its history. */
export function movePlayersBack(
	towns: readonly OpenGame[],
	town: number,
	from: GameSession,
	after: Game,
	tellRoom?: (moves: TownMove[]) => void
): void {
	const sessions = towns.map((one, i) => (i === town ? from : one.session));
	make(towns, followStep(sessions, town, after), tellRoom);
}
