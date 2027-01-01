import { describe, expect, it } from 'vitest';
import { decodePath, encodePath, fitPath, GRID, parsePath, pathText, placePath } from './path.ts';

const text = (d: string) => {
	const path = parsePath(d);
	return path && pathText(path);
};

describe('reading an SVG path', () => {
	it('writes every command out as plain moves, lines and curves', () => {
		expect(text('M10 10 20 20')).toBe('M10 10L20 20');
		expect(text('m10 10 5 5-5,5z')).toBe('M10 10L15 15L10 20Z');
		expect(text('M0 0H10V10h-10v-5')).toBe('M0 0L10 0L10 10L0 10L0 5');
		expect(text('M0 0c1 1 2 2 3 3s1 1 2 2')).toBe('M0 0C1 1 2 2 3 3C4 4 4 4 5 5');
		expect(text('M0 0Q3 3 6 0T12 0')).toBe('M0 0C2 2 4 2 6 0C8 -2 10 -2 12 0');
		// After a close, a relative move starts from where the closed part did.
		expect(text('M5 5l5 0 0 5zm1 1l1 1')).toBe('M5 5L10 5L10 10ZM6 6L7 7');
		expect(text('M.5.5-1e1 2')).toBe('M0.5 0.5L-10 2');
	});

	it('draws an arc as curves that stay on its circle', () => {
		const half = parsePath('M0 0A10 10 0 0 1 20 0')!;
		expect(half.filter((s) => s.cmd === 'C')).toHaveLength(2);
		// The top of the half circle, and its end.
		expect(half[1].at.slice(4).map(Math.round)).toEqual([10, -10]);
		expect(half[2].at.slice(4)).toEqual([20, 0]);
		// Its flags may run into the next number, and one too small for its ends is grown.
		expect(text('M0 0a10 10 0 0120 0')).toBe(text('M0 0A10 10 0 0 1 20 0'));
		expect(text('M0 0A1 1 0 0 1 20 0')).toBe(text('M0 0A10 10 0 0 1 20 0'));
		expect(text('M0 0A0 5 0 0 1 20 0')).toBe('M0 0C0 0 20 0 20 0');
	});

	it.each([
		'',
		'hello',
		'L10 10',
		'M0',
		'M0 0L1',
		'M0 0Z5 5',
		'M0 0L1e999 2',
		'M0 0<script>',
		`M0 0${'L1 1'.repeat(500)}`,
		'M0 0 '.padEnd(30_000)
	])('refuses %j', (d) => {
		expect(parsePath(d.slice(0, 30_000))).toBeUndefined();
	});
});

describe('a shape on the grid', () => {
	it('fits the grid in the middle, and stays put once there', () => {
		const fitted = fitPath(parsePath('M100 50L300 50L300 150L100 150Z')!)!;
		expect(pathText(fitted)).toBe('M0 21L84 21L84 63L0 63Z');
		expect(fitPath(fitted)).toEqual(fitted);
		expect(fitPath(parsePath('M5 5L5 5')!)).toBeUndefined();
	});

	it('is a short code that reads back the same', () => {
		const path = fitPath(parsePath(`M0 0${'l3 1c1 2 3 4 5 6'.repeat(60)}l-9 90${'z'}`)!)!;
		const code = encodePath(path);
		expect(code).not.toMatch(/[-~_;\s]/);
		expect(decodePath(code)).toEqual(path);
		const long = fitPath(parsePath(`M0 0${'l1 1'.repeat(200)}`)!)!;
		expect(decodePath(encodePath(long))).toEqual(long);
		expect(Math.max(...long.flatMap((s) => s.at))).toBe(GRID);
	});

	it.each(['', 'M1', 'L100', 'M100', 'M100L0', 'M100L2aa', 'X1aa', 'M100L1aaL1bb', 'M1aaL1b-'])(
		'refuses the code %j',
		(code) => {
			expect(decodePath(code)).toBeUndefined();
		}
	);

	it('goes where it is put: sized, turned and flipped about its middle', () => {
		const path = parsePath('M0 0L10 0')!;
		const place = { x: 50, y: 50, scale: 2, turn: 0 };
		expect(placePath(path, 5, place)).toBe('M40 40L60 40');
		expect(placePath(path, 5, { ...place, turn: 90 })).toBe('M60 40L60 60');
		expect(placePath(path, 5, { ...place, flip: true })).toBe('M60 40L40 40');
	});
});
