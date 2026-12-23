import { teamTone, type TeamTone } from '#lib/core/data/character-type.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { knownGameName } from '#lib/features/modes/game-names.ts';
import { tableGame, type TableTeam } from '#lib/features/modes/table-games.ts';

/** History's Game drop-down: every game together, or one game's id (`GameRecord.game`). */
export const ALL_GAMES = 'all';
export type GameChoice = string;

/** A game's name, as New game's Game drop-down gives it; its id if this device has never heard of it. */
export function gameName(game: string): string {
	return knownGameName(game) ?? game;
}

/**
 * A game's teams in its own words, each in the colour its file gives it; none for a game this device doesn't have.
 */
export function gameTeams(game: string): readonly TableTeam[] {
	const ruleset = rulesetById(game);
	if (!ruleset) return tableGame(game)?.teams ?? [];
	return ruleset.alignments.map(({ id, name }) => {
		const side = teamTone(id, ruleset);
		return { id, name, ...(side ? { side } : {}) };
	});
}

/** A team's name in its game's words ("Villagers"), or its id when the game doesn't name it. */
export function teamName(game: string, team: string): string {
	return gameTeams(game).find((a) => a.id === team)?.name ?? team;
}

/** The colour a team's pill wears; none for a team its game gives no colour. */
export function teamSide(game: string, team: string): TeamTone | undefined {
	return gameTeams(game).find((a) => a.id === team)?.side;
}

/**
 * The teams a game's winners were on: its winning team, or the teams of the seats that won when
 * several sides won at once (Before Sunup's town and Glory Hound); none when no one won.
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
