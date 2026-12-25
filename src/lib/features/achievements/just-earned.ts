/** What a game that just ended earned, worked out as the Achievements page does. */
import {
	earned,
	type Achievement,
	type AchievementSet,
	type TakenPart
} from '#lib/core/achievements/index.ts';
import type { GameId } from '#lib/core/model/types.ts';

export interface JustEarned {
	set: AchievementSet;
	achievement: Achievement;
}

/**
 * The achievements that `gameId` completed, set by set; with `before`, what this device knew of
 * the game until now, only those it completes with what it knows since.
 */
export function justEarned(
	sets: readonly AchievementSet[],
	games: readonly TakenPart[],
	gameId: GameId,
	before?: TakenPart
): JustEarned[] {
	const last = games.find((game) => game.gameId === gameId);
	if (!last) return [];
	const others = games.filter((game) => game !== last);
	const until = before ? [...others, before] : others;
	return sets.flatMap((set) => {
		if (set.game !== last.game) return [];
		const had = new Set(earned(set, until).map((e) => e.id));
		const now = new Set(earned(set, games).map((e) => e.id));
		return set.achievements
			.filter(({ id }) => now.has(id) && !had.has(id))
			.map((achievement) => ({ set, achievement }));
	});
}
