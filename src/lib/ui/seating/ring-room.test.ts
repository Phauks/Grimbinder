import { describe, expect, it } from 'vitest';
import { ringRoom } from './ring-room.ts';
import { DEFAULT_SEAT_LAYOUT, seatPoints } from './seat-layout.ts';

/** A ring of `count` players on a board this size. */
function ring(count: number, width: number, height: number, faces = false) {
	const size = { width, height };
	const points = seatPoints(
		Array.from({ length: count }, (_, i) => `seat-${i}`),
		DEFAULT_SEAT_LAYOUT,
		size
	);
	const at = points.map((p) => ({ x: (p.x / 100) * width, y: (p.y / 100) * height }));
	const gaps = at.map((a, i) => {
		const b = at[(i + 1) % count];
		return Math.hypot(a.x - b.x, a.y - b.y);
	});
	return {
		...ringRoom(points, size, faces),
		gap: Math.min(...gaps),
		top: Math.min(...at.map((p) => p.y))
	};
}

describe('ringRoom', () => {
	it('keeps marks under the names at a usual table on a phone', () => {
		for (const count of [5, 8, 10]) expect(ring(count, 390, 400).crowded).toBe(false);
	});

	it('moves marks to the corners and shrinks the tokens for 20 on a phone', () => {
		const { crowded, disc, gap, name } = ring(20, 390, 440);
		expect(crowded).toBe(true);
		// A token and its name fit before the next seat's token, and no name reaches the next.
		expect(disc + 14).toBeLessThanOrEqual(gap);
		expect(name).toBeLessThanOrEqual(gap);
	});

	it('uses the corners on the smallest phones, where a mark would reach the middle', () => {
		expect(ring(8, 304, 320).crowded).toBe(true);
	});

	it('leaves the middle clear of the seats at its sides', () => {
		const { centre } = ring(8, 520, 1000);
		// Seats sit near 9% and 91% of the width, each taking about 72 px with its mark.
		expect(centre).toBeGreaterThan(330);
		expect(centre).toBeLessThan(520 * 0.82 - 72);
	});

	it('leaves the middle clear of the seats over and under it', () => {
		// Ten on a laptop: the seats beside the top one reach furthest down over the middle.
		const { centreHeight, disc } = ring(10, 1000, 640);
		const points = seatPoints(
			Array.from({ length: 10 }, (_, i) => `seat-${i}`),
			DEFAULT_SEAT_LAYOUT,
			{ width: 1000, height: 640 }
		);
		const foot = (points[1]!.y / 100) * 640 + disc / 2 + 14 + 22;
		expect(centreHeight).toBeGreaterThan(200);
		expect(320 - centreHeight / 2).toBeGreaterThanOrEqual(foot);
	});

	it('lets a narrow middle be taller, as seats to its sides are not over it', () => {
		// Twelve on a phone: over the whole width the seats leave no height at all.
		const { centreHeight, coreHeight } = ring(12, 396, 384);
		expect(centreHeight).toBeLessThan(80);
		expect(coreHeight).toBeGreaterThan(150);
		for (const count of [1, 5, 12, 20]) {
			const room = ring(count, 969, 808);
			expect(room.coreHeight).toBeGreaterThanOrEqual(room.centreHeight);
		}
	});

	it('gives the middle the whole width when nobody sits beside it', () => {
		for (const count of [0, 1, 2]) expect(ring(count, 800, 700).centre).toBe(768);
		// Three have two at the sides of the middle.
		expect(ring(3, 800, 700).centre).toBeLessThan(700);
	});

	it('has room for 20 on a laptop, with a cap on the token size', () => {
		expect(ring(20, 960, 840).crowded).toBe(false);
		expect(ring(5, 2400, 1600).disc).toBe(96);
	});

	it('gives a size before the board is measured', () => {
		expect(ringRoom([{ x: 50, y: 10 }], { width: 0, height: 0 }).disc).toBeGreaterThan(0);
	});
});

describe('ringRoom with a middle whose height follows its width', () => {
	const board = { width: 980, height: 620 };
	const points = seatPoints(
		Array.from({ length: 7 }, (_, i) => `seat-${i}`),
		DEFAULT_SEAT_LAYOUT,
		board
	);
	const middle = (width: number) => [{ width, height: width * 0.6 }];

	it('makes it as wide as stays clear of the seats, moved down where that gives more', () => {
		const { fitted, shift, disc, centre } = ringRoom(points, board, false, middle);
		expect(fitted).toBeGreaterThan(200);
		expect(fitted).toBeLessThanOrEqual(centre);
		const mid = board.height / 2 + shift;
		for (const p of points) {
			const x = (p.x / 100) * board.width;
			const y = (p.y / 100) * board.height;
			if (Math.abs(x - board.width / 2) >= fitted / 2 + disc / 2) continue;
			// A seat over it ends with its name, one under it starts with its token.
			if (y < mid) expect(y + disc / 2 + 14).toBeLessThan(mid - fitted * 0.3);
			else expect(y - disc / 2).toBeGreaterThan(mid + fitted * 0.3);
		}
	});

	it('gives a low middle more width than a tall one', () => {
		const low = ringRoom(points, board, false, (width) => [{ width, height: width * 0.2 }]);
		expect(low.fitted).toBeGreaterThan(ringRoom(points, board, false, middle).fitted);
	});

	it('leaves a middle that fits nowhere where it was', () => {
		const { shift } = ringRoom(points, board, false, () => [{ width: 900, height: 900 }]);
		expect(shift).toBe(0);
	});
});

describe('ringRoom with faces from a call', () => {
	it('draws bigger tokens that still fit under the toolbar and beside each other', () => {
		for (const [count, width, height] of [
			[8, 970, 800],
			[8, 390, 420],
			[20, 390, 440]
		]) {
			const { disc, gap, top } = ring(count, width, height, true);
			expect(disc).toBeGreaterThanOrEqual(ring(count, width, height).disc);
			expect(disc / 2).toBeLessThanOrEqual(top);
			expect(disc + 14).toBeLessThanOrEqual(gap);
		}
		expect(ring(8, 970, 800, true).disc).toBeGreaterThan(130);
	});
});
