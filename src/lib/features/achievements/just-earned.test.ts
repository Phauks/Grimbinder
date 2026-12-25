import { describe, expect, it } from 'vitest';
import type { AchievementSet, TakenPart } from '#lib/core/achievements/index.ts';
import { tableRecord } from '#lib/core/stats/table-record.ts';
import { justEarned } from './just-earned.ts';

const game = (gameId: string, day: number, name = 'crooked-council'): TakenPart => ({
	record: tableRecord(
		{ game: name, winner: 'outlaw', rounds: 3, seats: [] },
		{ gameId, createdAt: day, endedAt: day }
	)
});
const set: AchievementSet = {
	id: 'set',
	name: 'Set',
	game: 'crooked-council',
	achievements: [1, 2, 3].map((count) => ({
		id: `games-${count}`,
		name: `${count}`,
		check: { kind: 'gamesPlayed', count }
	}))
};
const ids = (games: TakenPart[], gameId: string) =>
	justEarned([set], games, gameId).map(({ achievement }) => achievement.id);

describe('justEarned', () => {
	it('is what the game that ended completed, not what was earned before it', () => {
		expect(ids([game('a', 1)], 'a')).toEqual(['games-1']);
		expect(ids([game('a', 1), game('b', 2)], 'b')).toEqual(['games-2']);
	});

	it('is nothing for another game, or one with no record', () => {
		expect(ids([game('a', 1), game('b', 2, 'word-game')], 'b')).toEqual([]);
		expect(ids([game('a', 1)], 'gone')).toEqual([]);
	});
});
