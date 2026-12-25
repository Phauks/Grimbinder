/** A set's achievements as one person has them, and the orders the Achievements page lists them in. */
import {
	earned,
	progress,
	type Achievement,
	type AchievementSet,
	type TakenPart
} from '#lib/core/achievements/index.ts';
import { rarity, type Share } from '#lib/core/workshop/workshop-achievements.ts';

/** One achievement as this person has it. */
export interface MyAchievement {
	set: AchievementSet;
	achievement: Achievement;
	/** When it was earned (milliseconds since the epoch); none until then. */
	at?: number;
	have: number;
	need: number;
}

export interface MySet {
	set: AchievementSet;
	achievements: MyAchievement[];
	/** How many of them are earned. */
	earned: number;
}

export type StatusFilter = 'all' | 'earned' | 'locked';
export type AchievementOrder = 'set' | 'newest' | 'nearest' | 'rarest';

/** One set's achievements, each with when it was earned or how far along it is. */
export function mySet(set: AchievementSet, games: readonly TakenPart[]): MySet {
	const at = new Map(earned(set, games).map((e) => [e.id, e.earnedAt]));
	return {
		set,
		achievements: set.achievements.map((achievement) => {
			const when = at.get(achievement.id);
			return {
				set,
				achievement,
				...(when === undefined ? {} : { at: when }),
				...progress(set, achievement, games)
			};
		}),
		earned: at.size
	};
}

/** In the order chosen; achievements that tie keep their set's order. */
export function inOrder(
	rows: readonly MyAchievement[],
	order: AchievementOrder,
	secret: (row: MyAchievement) => boolean,
	/** The share of people who have it, when it is known. */
	shareOf: (row: MyAchievement) => Share | undefined = () => undefined
): MyAchievement[] {
	if (order === 'set') return [...rows];
	if (order === 'newest') return rows.toSorted((a, b) => (b.at ?? 0) - (a.at ?? 0));
	if (order === 'rarest') {
		// Those with no share to go by come last.
		const share = (row: MyAchievement) => {
			const known = secret(row) ? undefined : shareOf(row);
			return known ? rarity(known) : 101;
		};
		return rows.toSorted((a, b) => share(a) - share(b));
	}
	// The nearest to earned first, then what is earned already. How far along a secret one is
	// would give it away, so those come after everything still to earn.
	const rank = (row: MyAchievement) =>
		row.at !== undefined ? -2 : secret(row) ? -1 : row.have / row.need;
	return rows.toSorted((a, b) => rank(b) - rank(a));
}
