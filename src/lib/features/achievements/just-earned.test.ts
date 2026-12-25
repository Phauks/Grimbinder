import { describe, expect, it } from 'vitest';
import { takenPart, type AchievementSet, type TakenPart } from '#lib/core/achievements/index.ts';
import { tableRecord } from '#lib/core/stats/table-record.ts';
import { justEarned } from './just-earned.ts';

const game = (gameId: string, day: number, name = 'crooked-council'): TakenPart =>
	takenPart(
		tableRecord(
			{ game: name, winner: 'outlaw', rounds: 3, seats: [] },
			{ gameId, createdAt: day, endedAt: day }
		)
	);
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

	it('says only what more is known since, once the grimoire is shared', () => {
		const first: AchievementSet = {
			...set,
			achievements: [
				{ id: 'played', name: 'Played', check: { kind: 'gamesPlayed', count: 1 } },
				{ id: 'final', name: 'Final', check: { kind: 'inGame', where: { finalThree: true } } }
			]
		};
		const before: TakenPart = { ...game('a', 1), seat: { held: [], types: [] } };
		const now = justEarned([first], [{ ...before, finalThree: true }], 'a', before);
		expect(now.map(({ achievement }) => achievement.id)).toEqual(['final']);
	});

	it('is nothing for another game, or one with no record', () => {
		expect(ids([game('a', 1), game('b', 2, 'word-game')], 'b')).toEqual([]);
		expect(ids([game('a', 1)], 'gone')).toEqual([]);
	});
});
