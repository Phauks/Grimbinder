import { describe, expect, it } from 'vitest';
import type { AchievementSet } from '#lib/core/achievements/index.ts';
import type { Share } from '#lib/core/workshop/workshop-achievements.ts';
import { achievementSets } from './achievement-sets.svelte.ts';
import { inOrder, mySet, type MyAchievement } from './my-set.ts';

const set: AchievementSet = {
	id: 'set',
	name: 'Set',
	game: 'botc',
	achievements: ['a', 'b', 'c', 'd', 'e'].map((id) => ({
		id,
		name: id,
		...(id === 'c' ? { hidden: true } : {}),
		check: { kind: 'gamesPlayed', count: 10 }
	}))
};
const have: Record<string, Partial<MyAchievement>> = {
	a: { at: 100, have: 10 },
	b: { have: 3 },
	c: { have: 9 },
	d: { at: 200, have: 10 },
	e: { have: 7 }
};
const rows = mySet(set, []).achievements.map((row) => ({ ...row, ...have[row.achievement.id] }));
const secret = (row: MyAchievement) =>
	achievementSets.isSecret(row.set.id, row.achievement, row.at !== undefined);
const ids = (list: readonly MyAchievement[]) => list.map((row) => row.achievement.id).join('');

describe('the Achievements page’s order', () => {
	it('puts the newest, or the nearest to earned, first', () => {
		expect(ids(inOrder(rows, 'set', secret))).toBe('abcde');
		expect(ids(inOrder(rows, 'newest', secret))).toBe('dabce');
		// The hidden one is the nearest, but its place would say so.
		expect(ids(inOrder(rows, 'nearest', secret))).toBe('ebcad');
	});

	it('puts the rarest first, and what has no share last', () => {
		const shares: Record<string, Share> = {
			a: { percent: 95, end: 'over' },
			c: { percent: 5, end: 'under' },
			d: { percent: 5, end: 'under' },
			e: { percent: 5 }
		};
		const shareOf = (row: MyAchievement) => shares[row.achievement.id];
		// The hidden one is as rare as d, but it says nothing of itself.
		expect(ids(inOrder(rows, 'rarest', secret, shareOf))).toBe('deabc');
	});

	it('keeps a hidden achievement secret until it is earned or revealed', () => {
		const hidden = set.achievements[2];
		expect(achievementSets.isSecret('set', hidden, false)).toBe(true);
		expect(achievementSets.isSecret('set', hidden, true)).toBe(false);
		expect(achievementSets.isSecret('set', set.achievements[0], false)).toBe(false);
		achievementSets.reveal('set', 'c');
		expect(achievementSets.isSecret('set', hidden, false)).toBe(false);
		expect(ids(inOrder(rows, 'nearest', secret))).toBe('cebad');
	});
});
