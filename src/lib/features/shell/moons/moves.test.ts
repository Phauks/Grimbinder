import { describe, expect, it } from 'vitest';
import { LOGO_ART } from '../logo-art.ts';
import { lengthOf, litPath, moonTransform, poseAt, standing } from './draw.ts';
import { MOON_MOVES, moveAt, type MoonMove } from './moves.ts';

const moves = Object.entries<MoonMove>(MOON_MOVES);
const [left, right] = LOGO_ART.moons;

describe('the moves of the logo’s moons', () => {
	it.each(moves)('%s runs from 0 to 1 in order', (_, { ms, stagger, frames }) => {
		const times = frames.map((frame) => frame.at);
		expect(times[0]).toBe(0);
		expect(times.at(-1)).toBe(1);
		expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
		expect(ms).toBeGreaterThan(0);
		expect(stagger).toBeGreaterThanOrEqual(0);
	});

	// What the moons stand as once a move is over, so none ends with a jump.
	it.each([
		['appOpens', false],
		['appStillLoading', false],
		['menuOpens', false],
		['nightFalls', true],
		['dayBreaks', false]
	] as const)('what %s plays ends as the moons then stand', (moment, night) => {
		const move = moveAt(moment);
		if (!move) return;
		for (const index of [0, 1])
			expect(poseAt(move, lengthOf(move), index)).toEqual(standing(night));
	});

	it('moves the right moon after the left', () => {
		const move: MoonMove = { ms: 100, stagger: 50, frames: [{ at: 0 }, { at: 1, full: 1 }] };
		expect(lengthOf(move)).toBe(150);
		expect(poseAt(move, 50, 0).full).toBe(0.5);
		expect(poseAt(move, 50, 1).full).toBe(0);
		expect(poseAt(move, 100, 0).full).toBe(1);
		expect(poseAt(move, 100, 1).full).toBe(0.5);
	});
});

describe('the drawing of a moon', () => {
	it('is lit away from its shadow: the two crescents face each other', () => {
		expect(litPath(left, standing(false))).toBe(
			'M224.60 52.10A39.35 39.35 0 1 0 224.60 119.70A33.8 33.8 0 0 1 224.60 52.10Z'
		);
		expect(litPath(right, standing(false))).toBe(
			'M273.00 52.10A39.35 39.35 0 1 1 273.00 119.70A33.8 33.8 0 0 0 273.00 52.10Z'
		);
	});

	it('is a whole disc when full, and in its place when it neither sinks nor turns', () => {
		expect(litPath(left, standing(true))).toMatch(/^M165\.1 85\.9a39\.35 .*Z$/);
		expect(moonTransform(left, standing(true))).toBe('none');
	});
});
