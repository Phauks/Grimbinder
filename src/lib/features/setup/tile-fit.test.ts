import { describe, expect, it } from 'vitest';
import { fitTiles, TILE_GAP } from './tile-fit.ts';

const laptop = { width: 1300, height: 640, least: 88, most: 208 };
const phone = { width: 358, height: 600, least: 88, most: 208 };

describe('fitTiles', () => {
	it('fills the rows evenly where the tiles stay nearly as big', () => {
		expect(fitTiles(8, laptop).columns).toBe(4);
		expect(fitTiles(10, laptop).columns).toBe(5);
		expect(fitTiles(15, phone).columns).toBe(3);
	});

	it.each([1, 5, 7, 8, 12, 15, 20])('keeps %i tiles inside the screen', (count) => {
		for (const room of [laptop, phone]) {
			const { columns, size } = fitTiles(count, room);
			const rows = Math.ceil(count / columns);
			expect(columns * size + (columns - 1) * size * TILE_GAP).toBeLessThanOrEqual(
				room.width + 0.01
			);
			expect(size).toBeLessThanOrEqual(room.most);
			if (size >= room.least && count <= 15)
				expect(rows * size + (rows - 1) * size * TILE_GAP).toBeLessThanOrEqual(room.height + 0.01);
		}
	});

	it('scrolls three a row rather than shrink below the least size', () => {
		const { columns, size } = fitTiles(24, { ...phone, height: 300 });
		expect(columns).toBe(3);
		expect(size).toBeGreaterThan(phone.least);
	});
});
