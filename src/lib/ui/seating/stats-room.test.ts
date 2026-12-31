import { describe, expect, it } from 'vitest';
import { DEFAULT_SEAT_LAYOUT, seatTokenSize, sharedSeats } from './seat-layout.ts';
import { reachBelow, statsBox, type StatsRoom } from './stats-room.ts';

const room = (count: number): StatsRoom => ({ count, nameSize: 1, nameOffset: 0, rootFont: 16 });
const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ seatId: `s${i}` }));
const phone = { width: 390, height: 640 };
const prefs = { tokenAppearance: { tokenScale: 1 } };

describe('the room stats take under a name', () => {
	it('is none for a game that keeps none', () => {
		expect(statsBox({ x: 0, y: 0 }, 80, room(0))).toBeUndefined();
		expect(reachBelow(80, undefined)).toBe(0);
	});

	it('grows by a row for every two', () => {
		expect(reachBelow(80, room(2))).toBe(reachBelow(80, room(1)));
		expect(reachBelow(80, room(3))).toBeGreaterThan(reachBelow(80, room(2)));
	});

	it('starts lower where pronouns are under the name', () => {
		const lower = { ...room(2), pronouns: [false, true] };
		expect(reachBelow(80, lower) - reachBelow(80, room(2))).toBeCloseTo(0.105 * 80);
	});

	it('is kept on the town at the foot of the ring', () => {
		const { size, points } = sharedSeats(
			seats(8),
			DEFAULT_SEAT_LAYOUT,
			phone,
			undefined,
			false,
			prefs,
			undefined,
			room(4)
		);
		const lowest = Math.max(...points.map((p) => p.y));
		expect((lowest / 100) * phone.height + reachBelow(size, room(4))).toBeLessThanOrEqual(
			phone.height + 0.01
		);
	});

	it('makes smaller tokens only for a second row', () => {
		const ids = seats(15).map((s) => s.seatId);
		const board = { width: 700, height: 600 };
		const size = (count: number) => seatTokenSize(ids, DEFAULT_SEAT_LAYOUT, board, 1, room(count));
		expect(size(2)).toBe(size(0));
		expect(size(3)).toBeLessThan(size(2));
	});
});
