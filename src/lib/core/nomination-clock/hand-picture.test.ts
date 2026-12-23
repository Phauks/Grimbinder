import { describe, expect, it } from 'vitest';
import { drawnBox, handEnds, type Pixels } from './hand-picture.ts';

/** A picture whose pixel at x, y is solid where `solid` says, and see-through elsewhere. */
function drawing(width: number, height: number, solid: (x: number, y: number) => boolean): Pixels {
	const data = new Uint8ClampedArray(width * height * 4);
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++)
			if (solid(x, y)) data.set([200, 60, 40, 255], (y * width + x) * 4);
	return { width, height, data };
}

describe('a picture for the hand', () => {
	it('loses the empty space round it', () => {
		const picture = drawing(100, 50, (x, y) => x >= 10 && x < 90 && y >= 20 && y < 30);
		expect(drawnBox(picture)).toEqual({ x: 10, y: 20, width: 80, height: 10 });
		expect(drawnBox(drawing(10, 10, () => false))).toBeUndefined();
	});

	it('stretches only along its plain shaft, so its start and its tip keep their shape', () => {
		// A round start of 20 pixels, a bar, and an arrowhead over the last 30.
		const arrow = drawing(200, 40, (x, y) => {
			const off = Math.abs(y - 19.5);
			if (x < 20) return Math.hypot(x - 10, off) <= 10;
			if (x < 170) return off <= 4;
			return off <= ((200 - x) / 30) * 20;
		});
		const { base, tip } = handEnds(arrow);
		expect(base).toBeGreaterThanOrEqual(18);
		expect(base).toBeLessThanOrEqual(20);
		expect(tip).toBeGreaterThanOrEqual(29);
		expect(tip).toBeLessThanOrEqual(30);
	});

	it('keeps the tip of a hand with no plain part, and leaves some to stretch', () => {
		const blade = drawing(300, 60, (x, y) => Math.abs(y - 29.5) <= ((300 - x) / 300) * 30);
		const { base, tip } = handEnds(blade);
		expect(tip).toBe(90);
		expect(base).toBe(30);
		const stub = drawing(20, 60, (x, y) => Math.abs(y - 29.5) <= ((20 - x) / 20) * 30);
		const ends = handEnds(stub);
		expect(ends.base + ends.tip).toBeLessThan(20);
	});
});
