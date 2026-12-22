import { describe, expect, it } from 'vitest';
import { attitude, tiltReader } from './tilt.ts';

describe('a phone held on a forehead', () => {
	it('reads which way the screen faces, however the phone is turned', () => {
		expect(attitude(0, 0).facing).toBeCloseTo(1);
		// Upright as a portrait phone, and on either long side.
		expect(attitude(90, 0).facing).toBeCloseTo(0);
		expect(attitude(0, 90)).toMatchObject({ side: -1 });
		expect(attitude(0, 90).facing).toBeCloseTo(0);
		expect(attitude(0, -90).side).toBeCloseTo(1);
		// Face down, and a landscape phone tipped past upright towards the floor.
		expect(attitude(180, 0).facing).toBeCloseTo(-1);
		expect(attitude(180, 45).facing).toBeLessThan(-0.6);
	});

	it('tells one tilt at a time, once the phone has been held level', () => {
		const read = tiltReader();
		// Lying on a table, then lifted to the forehead.
		expect(read(1)).toBeUndefined();
		expect(read(0.1)).toBeUndefined();
		expect(read(-0.5)).toBeUndefined();
		expect(read(-0.7)).toBe('down');
		// Still down, and halfway back.
		expect(read(-0.9)).toBeUndefined();
		expect(read(-0.5)).toBeUndefined();
		expect(read(-0.8)).toBeUndefined();
		expect(read(0)).toBeUndefined();
		expect(read(0.7)).toBe('up');
	});
});
