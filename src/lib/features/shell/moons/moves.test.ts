import { describe, expect, it } from 'vitest';
import { LOGO_ART } from '#lib/core/logo/logo-art.ts';
import { lightOn, litPath } from '#lib/core/logo/moon-light.ts';
import { lengthOf, moonTransform, poseAt, standing } from './draw.ts';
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
		LOGO_ART.moons.forEach((moon, index) => {
			const { phase, ...rest } = poseAt(move, lengthOf(move), index);
			const stands = standing(night, moon);
			expect({ ...rest, phase: stands.phase }).toEqual(stands);
			expect(phase % 1).toBeCloseTo(stands.phase, 9);
		});
	});

	it.each(moves)('%s never takes a moon back through its phases', (_, move) => {
		for (const index of [0, 1]) {
			const phases = Array.from(
				{ length: 101 },
				(_, step) => poseAt(move, (lengthOf(move) * step) / 100, index).phase
			);
			phases.slice(1).forEach((phase, step) => expect(phase).toBeGreaterThanOrEqual(phases[step]));
		}
	});

	it('moves the right moon after the left', () => {
		const move: MoonMove = { ms: 100, stagger: 50, frames: [{ at: 0 }, { at: 1, sunk: 1 }] };
		expect(lengthOf(move)).toBe(150);
		expect(poseAt(move, 50, 0).sunk).toBe(0.5);
		expect(poseAt(move, 50, 1).sunk).toBe(0);
		expect(poseAt(move, 100, 0).sunk).toBe(1);
		expect(poseAt(move, 100, 1).sunk).toBe(0.5);
	});

	it('takes each moon forward to the next time its phase comes round, and whole months more', () => {
		const night: MoonMove = {
			ms: 100,
			stagger: 0,
			frames: [{ at: 0 }, { at: 0.5, phase: 'full' }, { at: 1, months: 1 }]
		};
		// The right moon waxes to full; the left passes new moon on its way there.
		expect(poseAt(night, 50, 1).phase).toBeCloseTo(0.5);
		expect(poseAt(night, 50, 0).phase).toBeCloseTo(1.5);
		expect(poseAt(night, 100, 1).phase).toBeCloseTo(2.19);
		expect(poseAt(night, 100, 0).phase).toBeCloseTo(2.81);
	});
});

describe('the drawing of a moon', () => {
	/** How much of the moon is lit across its middle. */
	const lit = (phase: number) => (1 - lightOn(phase).bulge) / 2;

	it.each([
		['new moon', 0, 0],
		['first quarter', 0.25, 0.5],
		['full moon', 0.5, 1],
		['last quarter', 0.75, 0.5],
		['the next new moon', 1, 0]
	])('at %s is lit as the real one is', (_, phase, share) => {
		expect(lit(phase)).toBeCloseTo(share);
	});

	it('is lit on the right while it waxes and on the left while it wanes', () => {
		expect([0.1, 0.4].map((phase) => lightOn(phase).waxing)).toEqual([true, true]);
		expect([0.6, 0.9].map((phase) => lightOn(phase).waxing)).toEqual([false, false]);
	});

	it('is lit away from the other moon as it stands: the two crescents face each other', () => {
		expect(litPath(left, standing(false, left))).toBe(
			'M204.45 46.55A39.35 39.35 0 0 0 204.45 125.25A14.49 39.35 0 0 1 204.45 46.55Z'
		);
		expect(litPath(right, standing(false, right))).toBe(
			'M293.15 46.55A39.35 39.35 0 0 1 293.15 125.25A14.49 39.35 0 0 0 293.15 46.55Z'
		);
	});

	it('is a whole disc when full, and in its place when it neither sinks nor turns', () => {
		expect(litPath(left, standing(true, left))).toContain('A39.35 39.35 0 0 0 204.45 46.55Z');
		expect(moonTransform(left, standing(true, left))).toBe('none');
	});
});
