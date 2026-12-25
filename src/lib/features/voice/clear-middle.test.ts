import { describe, expect, it } from 'vitest';
import { clearMiddle } from './clear-middle.ts';

const BOARD = { width: 1000, height: 1000 };

describe('the middle of the board a shared screen may take', () => {
	it('is what the seats at its sides leave', () => {
		const sides = [
			{ x: 25, y: 50 },
			{ x: 75, y: 50 }
		];
		// 250 from the middle, less half a seat of 100 and the gap of 8, both ways.
		expect(clearMiddle(sides, 100, BOARD, 60)).toBe(384);
	});

	it('is what the seats over and under it leave, its name and buttons counted', () => {
		const ends = [
			{ x: 50, y: 25 },
			{ x: 50, y: 75 }
		];
		expect(clearMiddle(ends, 100, BOARD, 60)).toBeCloseTo((324 * 16) / 9);
	});

	it('never fills the board, nor shrinks to nothing for a seat dragged to the middle', () => {
		expect(clearMiddle([], 100, BOARD, 60)).toBe(600);
		expect(clearMiddle([{ x: 50, y: 50 }], 100, BOARD, 60)).toBe(300);
	});
});
