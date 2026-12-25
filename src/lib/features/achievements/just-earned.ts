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

/** The achievements that `gameId` completed, set by set. */
export function justEarned(
	sets: readonly AchievementSet[],
	games: readonly TakenPart[],
	gameId: GameId
): JustEarned[] {
	const last = games.find(({ record }) => record.gameId === gameId);
	if (!last) return [];
	return sets.flatMap((set) => {
		if (set.game !== last.record.game) return [];
		const before = new Set(
			earned(
				set,
				games.filter((game) => game !== last)
			).map((e) => e.id)
		);
		const now = new Set(earned(set, games).map((e) => e.id));
		return set.achievements
			.filter(({ id }) => now.has(id) && !before.has(id))
			.map((achievement) => ({ set, achievement }));
	});
}
