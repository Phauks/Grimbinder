/**
 * Records of the games the app plays without a board (Trevor, 2026-12-18: History should show
 * every game that can be played): the word, table and election games. Each game says how its
 * round or game ended in a `TableResult`, by its own roles and teams, and History counts it
 * beside the board's games.
 */
import type { CharacterName } from '#lib/core/data/index.ts';
import { GAME_RECORD_VERSION, type GameRecord } from './record.ts';

export interface TableSeat {
	/** The player's name, as typed for the game. */
	name: string;
	/** The role's id in its game and its name ("imposter", "Imposter"). */
	role: string;
	roleName: string;
	/** The role's team, one of the result's `teams`. */
	team: string;
	won: boolean;
	/** Out of the game when it ended (voted out, killed). */
	dead?: boolean;
}

export interface TableResult {
	/** The game's id, as New game's Game drop-down names it ("imposter"). */
	game: string;
	/** The team that won, when one team did. */
	winner?: string;
	seats: TableSeat[];
	/** Rounds played before it ended (clue rounds, elections); 0 when it has none. */
	rounds: number;
}

/**
 * A finished table game's record. Roles are kept as `<game>/<role>`, as each game's own
 * characters are, so one game's Werewolf never counts as another's.
 */
export function tableRecord(
	result: TableResult,
	ids: { gameId: string; createdAt: number; endedAt: number }
): GameRecord {
	const characters: GameRecord['characters'] = {};
	const roleId = (role: string) => `${result.game}/${role}`;
	for (const seat of result.seats) {
		characters[roleId(seat.role)] = { name: seat.roleName as CharacterName, type: seat.team };
	}
	const record: GameRecord = {
		recordVersion: GAME_RECORD_VERSION,
		gameId: ids.gameId,
		game: result.game,
		role: 'storyteller',
		createdAt: ids.createdAt,
		endedAt: ids.endedAt,
		script: {},
		finalThree: false,
		days: result.rounds,
		seats: result.seats.map((seat, i) => {
			const character = { characterId: roleId(seat.role), alignment: seat.team };
			return {
				seatId: String(i),
				...(seat.name.trim() ? { playerName: seat.name.trim() } : {}),
				start: character,
				end: character,
				dead: seat.dead ?? false
			};
		}),
		ruleCharacters: [],
		dayLog: [],
		characters,
		winners: result.seats.flatMap((seat, i) => (seat.won ? [String(i)] : []))
	};
	if (result.winner) record.winner = result.winner;
	return record;
}
