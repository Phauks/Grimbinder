import { describe, expect, it } from 'vitest';
import { addBlocker, isEmptyMap, parseRoomMap, ROOM_TEMPLATES, roomFrom } from './room-map.ts';
import { laidOut, PICTURE_BOARD } from './room-templates.ts';
import { roomSeating } from './rooms.ts';
import { drawnLayout, inRoom, movedInto, seatPoints, seatTokenSize } from './seat-layout.ts';

// Trevor, 2026-12-25: "create some templates for rooms to make it easier to understand and use".
const BOARDS = {
	laptop: { width: 1000, height: 640 },
	square: { width: 620, height: 660 },
	phone: { width: 400, height: 640 }
};
const COUNTS = Array.from({ length: 16 }, (_, i) => i + 5);

describe('ready-made room layouts', () => {
	it.each(ROOM_TEMPLATES)('%s seats 5 to 20 clockwise, on the board and apart', (template) => {
		for (const [name, board] of Object.entries(BOARDS)) {
			for (const n of COUNTS) {
				const at = `${name}, ${n} seats`;
				const seating = roomSeating(n);
				const layout = drawnLayout(inRoom(roomFrom(template)), seating, board);
				expect(
					layout.map.spots.map((s) => s.seat),
					at
				).toEqual(seating.map((_, i) => i + 1));
				const px = seatPoints(seating, layout, board).map((p) => ({
					x: (p.x / 100) * board.width,
					y: (p.y / 100) * board.height
				}));
				const size = seatTokenSize(seating, layout, board);
				expect(size, at).toBeGreaterThanOrEqual(44);
				px.forEach((p, i) => {
					expect(p.x, at).toBeGreaterThan(20);
					expect(p.x, at).toBeLessThan(board.width - 20);
					expect(p.y, at).toBeGreaterThan(20);
					expect(p.y, at).toBeLessThan(board.height - 20);
					// Nobody is under anyone: at least three quarters of a token apart.
					for (const q of px.slice(i + 1))
						expect(Math.hypot(p.x - q.x, p.y - q.y), at).toBeGreaterThan(size * 0.75);
				});
				// Clockwise round the middle, as the seating order goes.
				const middle = { x: board.width / 2, y: board.height / 2 };
				const turns = px.map((p, i) => {
					const q = px[(i + 1) % px.length];
					const a = Math.atan2(p.y - middle.y, p.x - middle.x);
					const b = Math.atan2(q.y - middle.y, q.x - middle.x);
					return (b - a + 2 * Math.PI) % (2 * Math.PI);
				});
				expect(turns.reduce((sum, turn) => sum + turn, 0) / (2 * Math.PI), at).toBeCloseTo(1, 5);
			}
		}
	});

	it('keeps its layout until something is changed, then stays as it is', () => {
		const room = roomFrom('living');
		expect(isEmptyMap(room)).toBe(false);
		expect(parseRoomMap(JSON.parse(JSON.stringify(room)))).toEqual(room);
		const drawn = laidOut(room, 8, PICTURE_BOARD);
		expect(drawn.template).toBeUndefined();
		const changed = addBlocker(drawn, 'box');
		expect(changed.blockers).toHaveLength(2);
		expect(laidOut(changed, 12, PICTURE_BOARD)).toBe(changed);
		expect(parseRoomMap({ template: 'gone' })).toEqual({ spots: [], blockers: [] });
	});

	it('takes every player to a place when a game moves into it', () => {
		const layout = { ...inRoom({ spots: [], blockers: [] }), placed: { 'seat-1': { x: 1, y: 1 } } };
		expect(movedInto(layout, roomFrom('long'), roomSeating(8)).placed).toEqual({});
	});
});
