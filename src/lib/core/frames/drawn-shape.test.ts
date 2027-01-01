import { describe, expect, it } from 'vitest';
import { shapeOfOutlines, shapeOfStrokes, type Point } from './drawn-shape.ts';
import { GRID, pathText } from './path.ts';

// Plan M245 (Trevor, 2027-01-01: "Layers and your own shapes").

describe('a shape from an SVG file', () => {
	it('is every outline together, each where its transform puts it', () => {
		const shape = shapeOfOutlines([
			{ d: 'M0 0H10V10H0Z' },
			{ d: 'M0 0H10V10H0Z', matrix: [1, 0, 0, 1, 10, 10] }
		]);
		expect(pathText(shape!)).toBe('M0 0L42 0L42 42L0 42ZM42 42L84 42L84 84L42 84Z');
		const turned = shapeOfOutlines([{ d: 'M0 0H20V10H0Z', matrix: [0, 1, -1, 0, 0, 0] }]);
		expect(pathText(turned!)).toBe('M63 0L63 84L21 84L21 0Z');
	});

	it('is nothing when an outline can’t be read, or there is none', () => {
		expect(shapeOfOutlines([])).toBeUndefined();
		expect(shapeOfOutlines([{ d: 'M0 0L9 9' }, { d: 'oops' }])).toBeUndefined();
		const many = Array.from({ length: 300 }, () => ({ d: 'M0 0L9 9' }));
		expect(shapeOfOutlines(many)).toBeUndefined();
	});
});

describe('a shape drawn on the screen', () => {
	const circle = Array.from({ length: 200 }, (_, i): Point => {
		const a = (i / 200) * 2 * Math.PI;
		return [50 + 30 * Math.cos(a), 50 + 30 * Math.sin(a)];
	});

	it('is a closed, smooth outline with far fewer points than were drawn', () => {
		const shape = shapeOfStrokes([circle], 100)!;
		expect(shape.length).toBeGreaterThan(8);
		expect(shape.length).toBeLessThan(40);
		expect(shape.at(-1)!.cmd).toBe('Z');
		for (const { at } of shape.filter((s) => s.cmd === 'C')) {
			const [x, y] = at.slice(4);
			expect(Math.abs(Math.hypot(x - GRID / 2, y - GRID / 2) - GRID / 2)).toBeLessThan(3);
		}
	});

	it('keeps its corners', () => {
		const line = (a: Point, b: Point) =>
			Array.from({ length: 20 }, (_, i): Point => [
				a[0] + ((b[0] - a[0]) * i) / 20,
				a[1] + ((b[1] - a[1]) * i) / 20
			]);
		const square = [
			...line([10, 10], [90, 10]),
			...line([90, 10], [90, 90]),
			...line([90, 90], [10, 90]),
			...line([10, 90], [10, 10])
		];
		const ends = shapeOfStrokes([square], 100)!
			.filter((s) => s.cmd === 'C')
			.map((s) => s.at.slice(4).join(' '));
		for (const at of ['84 0', '84 84', '0 84', '0 0']) expect(ends).toContain(at);
	});

	it('mirrors each stroke when both halves are alike', () => {
		const half = circle.map(([x, y]): Point => [x / 2, y]);
		const moves = (both: boolean) =>
			shapeOfStrokes([half], 100, both)!.filter((s) => s.cmd === 'M').length;
		expect(moves(false)).toBe(1);
		expect(moves(true)).toBe(2);
	});

	it('is nothing for a dot', () => {
		expect(shapeOfStrokes([[[5, 5]]], 100)).toBeUndefined();
		expect(shapeOfStrokes([], 100)).toBeUndefined();
	});
});
