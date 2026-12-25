import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import { voteOrder } from '#lib/core/sync/room.ts';
import { clockHand, nominationArrow, ringMiddle, votesShown } from './vote-clock.ts';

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
	it('starts at the nominated player and stops short of the token', () => {
		expect(at(seats[1], 0)).toEqual({ angle: 0, length: 338 });
	});

	it('is as long on every seat, on a board wider than it is high', () => {
		const board = { width: 2000, height: 1000 };
		const lengths = [0, 1, 2, 3, 4].map(
			(counted) =>
				clockHand({
					vote: { order: voteOrder(seats, seats[1]), counted, nominee: seats[1] },
					places,
					board,
					size: 100
				})!.length
		);
		expect(new Set(lengths)).toEqual(new Set([338]));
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

describe('the arrow from who nominated to who was nominated', () => {
	const clock = { middle: { x: 500, y: 500 }, dial: 200, size: 100 };
	/** How near the line comes to the middle of the board. */
	const nearest = (from: [number, number], to: [number, number]) => {
		const { line } = nominationArrow({ x: from[0], y: from[1] }, { x: to[0], y: to[1] }, clock);
		const [ax, ay, bx, by, cx, cy] = line.match(/-?[\d.]+/g)!.map(Number);
		const at = (t: number, a: number, b: number, c: number) =>
			(1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c;
		return Math.min(
			...Array.from({ length: 101 }, (_, i) =>
				Math.hypot(at(i / 100, ax, bx, cx) - 500, at(i / 100, ay, by, cy) - 500)
			)
		);
	};

	it('runs straight between neighbours, clear of the clock', () => {
		expect(nearest([500, 100], [900, 500])).toBeCloseTo(Math.hypot(200, 200), 0);
	});

	it('bends round the clock when they sit across from each other', () => {
		expect(nearest([500, 100], [500, 900])).toBeGreaterThan(100);
		expect(nearest([100, 500], [900, 550])).toBeGreaterThan(100);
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
