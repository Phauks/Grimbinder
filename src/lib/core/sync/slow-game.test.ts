import { describe, expect, it } from 'vitest';
import { parseSlowGame, roomIdleMs } from './slow-game.ts';

const DAY = 24 * 60 * 60 * 1000;

describe('slow games', () => {
	it('reads only days and nights of one, two or three days', () => {
		expect(parseSlowGame({ days: 2, nights: 1, more: 'x' })).toEqual({ days: 2, nights: 1 });
		for (const raw of [
			undefined,
			null,
			'slow',
			{},
			{ days: 2 },
			{ days: 0, nights: 1 },
			{ days: 4, nights: 1 },
			{ days: '2', nights: 1 },
			{ days: 2, nights: 4 }
		])
			expect(parseSlowGame(raw)).toBeUndefined();
	});

	it('keeps a room a day, a slow game’s two weeks, and a week once it is over', () => {
		const seats: never[] = [];
		expect(roomIdleMs({})).toBe(DAY);
		expect(roomIdleMs({ gameId: 'a', public: { seats } })).toBe(DAY);
		const slow = { gameId: 'a', public: { seats, slow: { days: 1 as const, nights: 1 as const } } };
		expect(roomIdleMs(slow)).toBe(14 * DAY);
		expect(roomIdleMs({ ...slow, ended: { gameId: 'a' } })).toBe(7 * DAY);
		// The last game in the room is over, and a new one is played.
		expect(roomIdleMs({ ...slow, ended: { gameId: 'b' } })).toBe(14 * DAY);
	});
});
