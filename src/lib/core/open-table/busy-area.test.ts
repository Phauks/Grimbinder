import { describe, expect, it } from 'vitest';
import { busyArea } from './busy-area.ts';

const around = (x: number, y: number, count: number) =>
	Array.from({ length: count }, (_, i) => ({ x: x + (i % 5) * 20, y: y + (i % 4) * 20 }));

describe('where a table opens', () => {
	it('is all of one that is no larger than can be made out', () => {
		const size = { width: 800, height: 500 };
		expect(busyArea(around(100, 100, 20), size)).toEqual({ x: 400, y: 250, ...size });
	});

	it('is where most pieces lie on a large one, not the few kept far out', () => {
		const size = { width: 2000, height: 2000 };
		const area = busyArea([...around(300, 1200, 40), { x: 1990, y: 5 }, { x: 1990, y: 9 }], size);
		expect(area).toEqual({ x: 340, y: 1230, width: 160, height: 120 });
	});

	it('is all of a large one with nothing on it', () => {
		expect(busyArea([], { width: 900, height: 900 })).toMatchObject({ width: 900, height: 900 });
	});
});
