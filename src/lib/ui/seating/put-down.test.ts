import { describe, expect, it } from 'vitest';
import { CARD_TALL, putDown } from './put-down.ts';
import { ringRoom } from './ring-room.ts';
import { DEFAULT_SEAT_LAYOUT, seatPoints } from './seat-layout.ts';

const at = (players: number, width: number, height: number, wide = 1) => {
	const board = { width, height };
	const ids = Array.from({ length: players }, (_, i) => `seat-${i}`);
	const points = seatPoints(ids, DEFAULT_SEAT_LAYOUT, board);
	return { points, down: putDown(points, board, ringRoom(points, board), wide) };
};

const overlaps = (
	{ width, at }: ReturnType<typeof putDown>,
	board: { w: number; h: number },
	wide = 1
) =>
	at.some((a, i) =>
		at.some(
			(b, j) =>
				j > i &&
				(Math.abs(a.x - b.x) / 100) * board.w < width * wide &&
				(Math.abs(a.y - b.y) / 100) * board.h < width * CARD_TALL
		)
	);

describe('what the players put down', () => {
	it('never covers another’s, from 2 to 8 on a phone and 10 on a laptop', () => {
		for (const [most, w, h] of [
			[8, 360, 360],
			[8, 390, 420],
			[10, 900, 520]
		])
			for (let players = 2; players <= most; players++)
				expect([players, w, overlaps(at(players, w, h).down, { w, h })]).toEqual([
					players,
					w,
					false
				]);
	});

	it('leaves room for two from each where the game plays two', () => {
		const { down } = at(5, 900, 520, 1.4);
		expect(overlaps(down, { w: 900, h: 520 }, 1.4)).toBe(false);
	});

	it('lies between its player and the middle', () => {
		const { points, down } = at(6, 900, 520);
		down.at.forEach((card, i) => {
			const seat = points[i];
			expect(Math.hypot(card.x - 50, card.y - 50)).toBeLessThan(
				Math.hypot(seat.x - 50, seat.y - 50)
			);
			expect((card.x - 50) * (seat.x - 50)).toBeGreaterThanOrEqual(-0.001);
			expect((card.y - 50) * (seat.y - 50)).toBeGreaterThanOrEqual(-0.001);
		});
	});

	it('stands a board not yet measured', () => {
		expect(at(4, 0, 0).down.at).toHaveLength(4);
	});
});
