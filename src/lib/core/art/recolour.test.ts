import { describe, expect, it } from 'vitest';
import { ICON_COLOURS } from '#lib/core/data/image-colour.ts';
import { parseHex, recolour } from './recolour.ts';

const BLUE = parseHex(ICON_COLOURS.blue);
/** Pixels of these greys, solid. */
const greys = (...values: number[]) => new Uint8ClampedArray(values.flatMap((v) => [v, v, v, 255]));
const pixel = (data: Uint8ClampedArray, i: number) => [...data.subarray(i * 4, i * 4 + 4)];
const sum = (data: Uint8ClampedArray, i: number) =>
	pixel(data, i)
		.slice(0, 3)
		.reduce((a, b) => a + b, 0);

describe('recolour', () => {
	it('gives every part of the picture the colour, darks still darker than lights', () => {
		const data = greys(0, 60, 120, 180, 255);
		recolour(data, BLUE, 1);
		for (let i = 0; i < 5; i++) {
			const [r, , b] = pixel(data, i);
			expect(b).toBeGreaterThan(r);
			if (i) expect(sum(data, i)).toBeGreaterThan(sum(data, i - 1));
		}
	});
	it('makes a picture of one flat tone the colour itself, whatever the tone', () => {
		for (const tone of [0, 128, 255]) {
			const data = greys(tone, tone, tone);
			recolour(data, BLUE, 1);
			expect(pixel(data, 1)).toEqual([...BLUE, 255]);
		}
	});
	it('leaves see-through parts, and mixes with the picture’s own colours by strength', () => {
		const data = new Uint8ClampedArray([200, 100, 0, 0, 200, 100, 0, 90, ...greys(0, 255)]);
		const before = data.slice();
		recolour(data, BLUE, 1);
		expect(pixel(data, 0)).toEqual([200, 100, 0, 0]);
		expect(pixel(data, 1)[3]).toBe(90);
		const none = before.slice();
		recolour(none, BLUE, 0);
		expect(none).toEqual(before);
	});
	it('does nothing to an empty picture', () => {
		const data = new Uint8ClampedArray(16);
		recolour(data, BLUE, 1);
		expect([...data]).toEqual(Array(16).fill(0));
	});
});
