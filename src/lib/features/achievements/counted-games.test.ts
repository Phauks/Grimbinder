import { afterEach, describe, expect, it } from 'vitest';
import { takenPart, type AchievementSet, type TakenPart } from '#lib/core/achievements/index.ts';
import { tableRecord } from '#lib/core/stats/table-record.ts';
import { downloads } from '#lib/features/workshop/workshop-downloads.svelte.ts';
import { achievementSets } from './achievement-sets.svelte.ts';
import { countedGame } from './my-achievements.svelte.ts';
import { mySet } from './my-set.ts';

const played = (game: string): TakenPart =>
	countedGame(
		takenPart(
			tableRecord(
				{ game, winner: 'village', rounds: 3, seats: [] },
				{ gameId: 'a', createdAt: 1, endedAt: 2 }
			)
		)
	);
const setFor = (game: string): AchievementSet => ({
	id: 'set',
	name: 'Set',
	game,
	achievements: [{ id: 'one', name: 'One', check: { kind: 'gamesPlayed', count: 1 } }]
});
const earnedBy = (setGame: string, game: string) => {
	achievementSets.show([setFor(setGame)]);
	return mySet(achievementSets.counted[0], [played(game)]).earned;
};

afterEach(() => {
	achievementSets.show([]);
	downloads.delete('abcdefghij');
});

describe('the games a set counts', () => {
	it('are its game under any id: its Workshop item, its file or the one the app had', () => {
		const ids = ['8jp6ct4jc3', 'wildheart-werewolf', 'werewolf'];
		for (const set of ids) for (const game of ids) expect(earnedBy(set, game)).toBe(1);
	});

	it('are those of a downloaded game its item names', () => {
		downloads.set('abcdefghij', { kind: 'game', ref: 'my-game', version: 1 });
		expect(earnedBy('abcdefghij', 'my-game')).toBe(1);
		expect(earnedBy('my-game', 'my-game')).toBe(1);
	});

	it('are not another game', () => {
		expect(earnedBy('8jp6ct4jc3', 'wildheart-mafia')).toBe(0);
	});

	it("keep the set's own file as its maker wrote it", () => {
		achievementSets.show([setFor('8jp6ct4jc3')]);
		expect(achievementSets.list[0].game).toBe('8jp6ct4jc3');
	});
});
