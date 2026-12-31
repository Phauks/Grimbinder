import { describe, expect, it } from 'vitest';
import { callRow } from './call-row.ts';

describe('the faces under the board', () => {
	it('are in one row while each has room at its smallest', () => {
		expect(callRow(6, 1000, 90, false)).toEqual({ rows: 1, across: 6 });
		expect(callRow(11, 1000, 90, false)).toEqual({ rows: 1, across: 11 });
	});

	it('are in two for a full game of 15 and the Storyteller, the first with one more if odd', () => {
		expect(callRow(16, 1000, 90, false)).toEqual({ rows: 2, across: 8 });
		expect(callRow(15, 1000, 90, false)).toEqual({ rows: 2, across: 8 });
	});

	it('stay in one, to swipe, on a narrow screen', () => {
		expect(callRow(16, 390, 90, true)).toEqual({ rows: 1, across: 16 });
	});
});
