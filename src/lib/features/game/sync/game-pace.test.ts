import { expect, it } from 'vitest';
import { GamePace, LARGE_EVERY_MS, LARGE_GAME } from './game-pace.ts';

it('sends a large game less often, and any other as soon as it is asked', () => {
	const pace = new GamePace();
	expect(pace.wait('g', 0)).toBe(0);
	pace.sent('g', LARGE_GAME + 1, 1000);
	expect(pace.wait('g', 1000)).toBe(LARGE_EVERY_MS);
	expect(pace.wait('g', 61_000)).toBe(LARGE_EVERY_MS - 60_000);
	expect(pace.wait('g', 1000 + LARGE_EVERY_MS)).toBe(0);
	expect(pace.wait('other', 1000)).toBe(0);
	pace.sent('g', LARGE_GAME, 2000);
	expect(pace.wait('g', 2000)).toBe(0);
});
