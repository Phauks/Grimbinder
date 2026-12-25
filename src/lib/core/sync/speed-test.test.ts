import { describe, expect, it } from 'vitest';
import { roundSpeed, speedOf, SPEED_STEPS } from './speed-test.ts';

/** A connection of `mbps`, and what was moved over it. */
function line(mbps: number) {
	const moved: number[] = [];
	const move = async (bytes: number) => {
		moved.push(bytes);
		return (bytes * 8) / 1000 / mbps;
	};
	return { move, moved };
}

describe('Test speed', () => {
	it('moves little on a slow connection, and more on a fast one', async () => {
		const slow = line(0.5);
		expect(await speedOf(slow.move)).toBeCloseTo(0.5);
		expect(slow.moved).toEqual([SPEED_STEPS[0]]);
		const fast = line(300);
		expect(await speedOf(fast.move)).toBeCloseTo(300);
		expect(fast.moved).toEqual(SPEED_STEPS);
	});

	it('is shown whole from 10 up, with one decimal under it', () => {
		expect([0.02, 0.44, 9.96, 23.4].map(roundSpeed)).toEqual([0.1, 0.4, 10, 23]);
	});
});
