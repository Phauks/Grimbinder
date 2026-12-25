import { describe, expect, it } from 'vitest';
import { rowsFor, withNow } from './stream-rows.ts';

describe('faces in rows', () => {
	it('has a place for every tile, as large as the page allows', () => {
		for (let count = 1; count <= 22; count++) {
			const { columns, rows } = rowsFor(count);
			expect(columns * rows).toBeGreaterThanOrEqual(count);
			expect(columns * (rows - 1)).toBeLessThan(count);
		}
		// Eight players, a Storyteller and what is happening now.
		expect(rowsFor(10)).toEqual({ columns: 4, rows: 3 });
		// A full table of fifteen.
		expect(rowsFor(17)).toEqual({ columns: 6, rows: 3 });
	});

	it('keeps places side by side for what is happening now', () => {
		expect(withNow(9, 1)).toEqual({ columns: 4, rows: 3, now: 2 });
		for (let faces = 1; faces <= 21; faces++) {
			const { columns, rows, now } = withNow(faces, 2);
			const taken = Math.ceil(faces / columns) + (now === 1 && faces % columns ? 1 : 0);
			expect(columns === 1 || columns - now + 1 >= 2, `${faces} faces`).toBe(true);
			expect(taken + (now === 1 && faces % columns === 0 ? 1 : 0)).toBeLessThanOrEqual(rows);
		}
	});
});
