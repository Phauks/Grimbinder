import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import type { AlignmentRule } from '#lib/core/data/ruleset/types.ts';

/** History's Game drop-down: every game together, or one game's id (`GameRecord.game`). */
export const ALL_GAMES = 'all';
export type GameChoice = string;

/** A game's name, as New game's Game drop-down gives it; its id if the app no longer plays it. */
export function gameName(game: string): string {
	return rulesetById(game)?.name ?? game;
}

/** A game's teams, in its own words; none for a game the app no longer plays. */
function gameTeams(game: string): readonly AlignmentRule[] {
	return rulesetById(game)?.alignments ?? [];
}

/** A team's name in its game's words ("Villagers"), or its id when the game doesn't name it. */
export function teamName(game: string, alignment: string): string {
	return gameTeams(game).find((a) => a.id === alignment)?.name ?? alignment;
}

/** Each game played in these records with its count, most played first (ties keep their order). */
export function gamesPlayed(
	records: readonly { game: string }[]
): { game: string; games: number }[] {
	const counts = new Map<string, number>();
	for (const r of records) counts.set(r.game, (counts.get(r.game) ?? 0) + 1);
	return [...counts].map(([game, games]) => ({ game, games })).sort((a, b) => b.games - a.games);
}
