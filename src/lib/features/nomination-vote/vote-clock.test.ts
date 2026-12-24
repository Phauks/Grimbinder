import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import { voteOrder } from '#lib/core/sync/room.ts';
import { clockHand, ringMiddle, votesShown } from './vote-clock.ts';

const seats = ['top', 'right', 'bottom', 'left'] as SeatId[];
const places = new Map(
	[
		{ x: 50, y: 10 },
		{ x: 90, y: 50 },
		{ x: 50, y: 90 },
		{ x: 10, y: 50 }
	].map((p, i) => [seats[i], p])
);
const at = (nominee: SeatId, counted: number) =>
	clockHand({
		vote: { order: voteOrder(seats, nominee), counted, nominee },
		places,
		board: { width: 1000, height: 1000 },
		size: 100
	});

describe('the vote’s clock hand', () => {
	it('starts at the nominated player and stops at the rim of the token', () => {
		expect(at(seats[1], 0)).toEqual({ angle: 0, length: 350 });
	});

	it('only ever turns clockwise, a whole turn by the end', () => {
		for (const nominee of seats) {
			const angles = [0, 1, 2, 3, 4].map((n) => at(nominee, n)!.angle);
			for (let i = 1; i < angles.length; i++) expect(angles[i] - angles[i - 1]).toBeCloseTo(90);
			expect(angles[4] - angles[0]).toBeCloseTo(360);
		}
	});

	it('turns from the middle of the ring, wherever the ring is on the board', () => {
		expect(
			ringMiddle([
				{ x: 20, y: 10 },
				{ x: 40, y: 70 },
				{ x: 30, y: 30 }
			])
		).toEqual({
			x: 30,
			y: 40
		});
		expect(ringMiddle([])).toEqual({ x: 50, y: 50 });
	});
});

describe('the votes shown', () => {
	const vote = { order: seats, counted: 2, hands: [seats[0], seats[1], seats[3]] };

	it('counts the hands the count has reached, each for what it is worth', () => {
		expect(votesShown(vote)).toBe(2);
		expect(votesShown({ ...vote, worth: { [seats[1]]: 3 } })).toBe(4);
		expect(votesShown({ ...vote, worth: { [seats[3]]: 3 } })).toBe(2);
	});

	it('takes away a hand that counts against', () => {
		expect(votesShown({ ...vote, worth: { [seats[1]]: -1 } })).toBe(0);
	});
});
