import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { tableGame, type TableTeam } from '#lib/features/modes/table-games.ts';

/** History's Game drop-down: every game together, or one game's id (`GameRecord.game`). */
export const ALL_GAMES = 'all';
export type GameChoice = string;

/** A game's name, as New game's Game drop-down gives it; its id if the app no longer plays it. */
export function gameName(game: string): string {
	return rulesetById(game)?.name ?? tableGame(game)?.name ?? game;
}

/**
 * A game's teams in its own words, each in the good or evil colour when it is one of those
 * sides; none for a game the app no longer plays.
 */
export function gameTeams(game: string): readonly TableTeam[] {
	const ruleset = rulesetById(game);
	if (!ruleset) return tableGame(game)?.teams ?? [];
	return ruleset.alignments.map(({ id, name }) => ({
		id,
		name,
		...(id === 'good' || id === 'evil' ? { side: id } : {})
	}));
}

/** A team's name in its game's words ("Villagers"), or its id when the game doesn't name it. */
export function teamName(game: string, team: string): string {
	return gameTeams(game).find((a) => a.id === team)?.name ?? team;
}

/** The colour a team's pill wears: good, evil, or neither. */
export function teamSide(game: string, team: string): 'good' | 'evil' | undefined {
	return gameTeams(game).find((a) => a.id === team)?.side;
}

/**
 * The teams a game's winners were on: its winning team, or the teams of the seats that won when
 * several sides won at once (One Night's village and Tanner); none when no one won.
 */
export function winningTeams(record: {
	winner?: string;
	winners?: readonly string[];
	seats: readonly { seatId: string; end?: { alignment?: string } }[];
}): string[] {
	if (record.winner) return [record.winner];
	const won = new Set(record.winners ?? []);
	return [
		...new Set(
			record.seats.flatMap((seat) =>
				won.has(seat.seatId) && seat.end?.alignment ? [seat.end.alignment] : []
			)
		)
	];
}

/** Each game played in these records with its count, most played first (ties keep their order). */
export function gamesPlayed(
	records: readonly { game: string }[]
): { game: string; games: number }[] {
	const counts = new Map<string, number>();
	for (const r of records) counts.set(r.game, (counts.get(r.game) ?? 0) + 1);
	return [...counts].map(([game, games]) => ({ game, games })).sort((a, b) => b.games - a.games);
}
