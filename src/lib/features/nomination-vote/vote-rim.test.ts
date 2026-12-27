import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import { bulbSize, rimMarks, segmentPath } from './vote-rim.ts';

const ids = ['a', 'b', 'c', 'd'] as SeatId[];
/** At the top, right, bottom and left. */
const angles = new Map(ids.map((id, i) => [id, i * 90 - 90]));

describe('the marks round a vote’s clock', () => {
	it('says who was counted, who was passed and whose hand is up', () => {
		const vote = { order: ids, counted: 2, hands: [ids[1], ids[2]] };
		const states = rimMarks(vote, angles).map((mark) => [mark.seatId, mark.state]);
		expect(Object.fromEntries(states)).toEqual({
			a: 'passed',
			b: 'counted',
			c: 'raised',
			d: 'waiting'
		});
	});

	it('shares the whole rim between them, each part round its own player', () => {
		const marks = rimMarks({ order: ids, counted: 0, hands: [] }, angles);
		expect(marks.map((mark) => mark.to - mark.from)).toEqual([90, 90, 90, 90]);
		for (const { from, angle, to } of marks) expect((from + to) / 2).toBe(angle);
		// One player alone has all of it.
		const [alone] = rimMarks({ order: [ids[0]], counted: 0, hands: [] }, angles);
		expect(alone.to - alone.from).toBe(360);
		expect(segmentPath(alone)).toContain(' 0 1 1 ');
	});

	it('leaves out a player with no place on the board', () => {
		const vote = { order: ids, counted: 0, hands: [] };
		expect(rimMarks(vote, new Map([[ids[2], 90]]))).toHaveLength(1);
		expect(rimMarks(vote, new Map())).toEqual([]);
	});

	it('keeps bulbs apart at a big table', () => {
		for (const players of [5, 15, 20, 40])
			expect(2 * bulbSize(players)).toBeLessThan((2 * Math.PI * 40.8) / players);
	});
});
