import { describe, expect, it } from 'vitest';
import {
	addBlocker,
	addDrawn,
	addSpot,
	blockerCorners,
	closeOutline,
	EMPTY_ROOM_MAP,
	freeSeat,
	moveCorner,
	moveGroup,
	nameSpot,
	parseRoomMap,
	removeFromMap,
	snapFrom,
	spotGroups,
	spotSeat,
	stretchBlocker,
	turnBlocker,
	type MapPoint
} from './room-map.ts';
import {
	canSpread,
	DEFAULT_SEAT_LAYOUT,
	inRoom,
	isDefaultLayout,
	onRing,
	parseSeatLayout,
	ringOnly,
	seatPoints,
	spotsPlaced,
	spreadEvenly,
	withMap,
	withPlaced,
	withSpot
} from './seat-layout.ts';

// Trevor, 2026-12-18: "each is just a pre-set seat on a location, or a blocker like a
// table", and "make sure that people can get actual right angles 30, 45, degrees, etc."

const square = { width: 400, height: 400 };
const wide = { width: 800, height: 400 };
const seats = ['a', 'b', 'c', 'd', 'e'];

/** The angle of the line from `a` to `b` on `board`, in degrees. */
function angle(a: MapPoint, b: MapPoint, board = wide): number {
	const dx = ((b.x - a.x) / 100) * board.width;
	const dy = ((b.y - a.y) / 100) * board.height;
	return (Math.atan2(dy, dx) * 180) / Math.PI;
}

describe('seat spots', () => {
	it('gives a new spot the lowest seat with none, and one spot to a seat', () => {
		let map = addSpot(EMPTY_ROOM_MAP, { x: 10, y: 10 });
		map = addSpot(map, { x: 20, y: 10 });
		expect(map.spots.map((s) => [s.id, s.seat])).toEqual([
			['s1', 1],
			['s2', 2]
		]);
		expect(freeSeat(map)).toBe(3);
		// Seat 1 again: its old spot goes.
		map = addSpot(map, { x: 90, y: 90 }, 1);
		expect(map.spots.map((s) => s.seat)).toEqual([2, 1]);
		expect(map.spots[1].at).toEqual({ x: 90, y: 90 });
	});

	it('swaps two spots’ seats when one is given the other’s seat', () => {
		const map = addSpot(addSpot(EMPTY_ROOM_MAP, { x: 10, y: 10 }), { x: 20, y: 10 });
		expect(spotSeat(map, 's1', 2).spots.map((s) => s.seat)).toEqual([2, 1]);
	});

	it('groups spots that share a name, labelled over their middle', () => {
		let map = addSpot(addSpot(EMPTY_ROOM_MAP, { x: 40, y: 20 }), { x: 60, y: 30 });
		map = nameSpot(nameSpot(map, 's1', ' Black couch '), 's2', 'Black couch');
		expect(spotGroups(map)).toEqual([
			{ name: 'Black couch', at: { x: 50, y: 20 }, spots: map.spots }
		]);
	});

	it('sits each seat on the spot for its number, before the ring, after a hand-placed spot', () => {
		const layout = inRoom(addSpot(EMPTY_ROOM_MAP, { x: 30, y: 70 }, 2));
		const ring = seatPoints(seats, DEFAULT_SEAT_LAYOUT, square);
		const points = seatPoints(seats, layout, square);
		expect(points[1]).toEqual({ x: 30, y: 70 });
		expect(points[0]).toEqual(ring[0]);
		expect(onRing(layout, 'b', 1)).toBe(false);
		expect(onRing(layout, 'a', 0)).toBe(true);
		// Placed by hand in this game: there instead.
		expect(seatPoints(seats, withPlaced(layout, 'b', { x: 50, y: 50 }), square)[1]).toEqual({
			x: 50,
			y: 50
		});
		// The ring as if no seat were off it.
		expect(seatPoints(seats, ringOnly(layout), square)).toEqual(ring);
	});

	it('gives a seat dropped on an empty spot that spot, in every game', () => {
		const map = addSpot(addSpot(EMPTY_ROOM_MAP, { x: 10, y: 10 }, 3), { x: 90, y: 90 }, 9);
		const layout = withSpot(withPlaced(inRoom(map), 'c', { x: 50, y: 50 }), 'c', 2, 's2');
		expect(layout.placed).toEqual({});
		// Seat 3 sits on the dropped-on spot; its old spot is for seat 9 now.
		expect(layout.map.spots.map((s) => [s.id, s.seat])).toEqual([
			['s1', 9],
			['s2', 3]
		]);
	});

	it('leaves a seat where it was drawn when its spot is taken away', () => {
		const layout = inRoom(addSpot(EMPTY_ROOM_MAP, { x: 30, y: 70 }, 2));
		const after = withMap(layout, removeFromMap(layout.map, 's1'), seats);
		expect(after.placed).toEqual({ b: { x: 30, y: 70 } });
	});

	it('hands phones each seat on a spot as placed by hand, with no map', () => {
		const layout = inRoom(addBlocker(addSpot(EMPTY_ROOM_MAP, { x: 30, y: 70 }, 2), 'box'));
		const phone = spotsPlaced(layout, seats);
		expect(phone.placed).toEqual({ b: { x: 30, y: 70 } });
		expect(phone.map).toEqual(EMPTY_ROOM_MAP);
	});

	it('keeps the room when Distribute puts everyone else back on the ring', () => {
		const layout = withPlaced(inRoom(addSpot(EMPTY_ROOM_MAP, { x: 30, y: 70 })), 'c', {
			x: 40,
			y: 40
		});
		expect(canSpread(layout)).toBe(true);
		const spread = spreadEvenly(layout);
		expect(spread.map).toBe(layout.map);
		expect(canSpread(spread)).toBe(false);
		expect(isDefaultLayout(spread)).toBe(false);
		expect(isDefaultLayout(DEFAULT_SEAT_LAYOUT)).toBe(true);
	});
});

describe('blockers', () => {
	it('adds a box in the middle, unturned', () => {
		expect(addBlocker(EMPTY_ROOM_MAP, 'box').blockers).toEqual([
			{ id: 'b1', shape: 'box', at: { x: 50, y: 50 }, width: 30, depth: 18, turn: 0 }
		]);
	});

	it('turns only to whole steps of 15°', () => {
		const map = addBlocker(EMPTY_ROOM_MAP, 'box');
		expect(turnBlocker(map, 'b1', 44).blockers[0].turn).toBe(45);
		expect(turnBlocker(map, 'b1', 29).blockers[0].turn).toBe(30);
		expect(turnBlocker(map, 'b1', 92).blockers[0].turn).toBe(90);
		expect(turnBlocker(map, 'b1', -15).blockers[0].turn).toBe(345);
	});

	it('stretches from a corner while the opposite corner stays put, turned or not', () => {
		for (const turn of [0, 90, 30]) {
			const map = turnBlocker(addBlocker(EMPTY_ROOM_MAP, 'box'), 'b1', turn);
			const corners = (m: typeof map) =>
				blockerCorners(
					{ ...m.blockers[0], corners: boxCorners(m.blockers[0].width, m.blockers[0].depth) },
					wide
				);
			const before = corners(map);
			// Drag the bottom right corner further out.
			const to = { x: before[2].x + 5, y: before[2].y + 5 };
			const after = corners(stretchBlocker(map, 'b1', { cx: 1, cy: 1 }, to, wide));
			expect(after[0].x).toBeCloseTo(before[0].x, 0);
			expect(after[0].y).toBeCloseTo(before[0].y, 0);
		}
	});

	it('never stretches a side below the smallest size', () => {
		const map = addBlocker(EMPTY_ROOM_MAP, 'round');
		const tiny = stretchBlocker(map, 'b1', { cx: 1, cy: 1 }, { x: 0, y: 0 }, square);
		expect(tiny.blockers[0].width).toBeGreaterThanOrEqual(4);
		expect(tiny.blockers[0].depth).toBeGreaterThanOrEqual(4);
	});
});

const boxCorners = (w: number, d: number) => [
	{ x: -w / 2, y: -d / 2 },
	{ x: w / 2, y: -d / 2 },
	{ x: w / 2, y: d / 2 },
	{ x: -w / 2, y: d / 2 }
];

describe('drawing an outline', () => {
	it('snaps each edge to an exact 15° step on screen, keeping its length', () => {
		const from = { x: 20, y: 50 };
		// Nearly level, nearly 30° and nearly straight down, on a board twice as wide as tall.
		expect(angle(from, snapFrom(from, { x: 60, y: 51 }, wide))).toBeCloseTo(0, 6);
		expect(angle(from, snapFrom(from, { x: 40, y: 72 }, wide))).toBeCloseTo(30, 6);
		expect(angle(from, snapFrom(from, { x: 21, y: 90 }, wide))).toBeCloseTo(90, 6);
		expect(angle(from, snapFrom(from, { x: 40, y: 88 }, wide))).toBeCloseTo(45, 6);
	});

	it('slides the last corner so the edge back to the first is exact too', () => {
		// Four corners drawn roughly square: each edge snapped as drawn, the last one a little off.
		const drawn = [
			{ x: 20, y: 20 },
			{ x: 60, y: 20 },
			{ x: 60, y: 60 },
			{ x: 22, y: 60 }
		];
		const closed = closeOutline(drawn, wide);
		expect(closed[3].x).toBeCloseTo(20, 6);
		expect(closed[3].y).toBeCloseTo(60, 6);
		expect(angle(closed[3], closed[0])).toBeCloseTo(-90, 6);
	});

	it('makes a blocker from three or more corners, centred in them', () => {
		expect(addDrawn(EMPTY_ROOM_MAP, [{ x: 0, y: 0 }], square)).toBe(EMPTY_ROOM_MAP);
		const l = [
			{ x: 60, y: 10 },
			{ x: 90, y: 10 },
			{ x: 90, y: 40 },
			{ x: 80, y: 40 },
			{ x: 80, y: 20 },
			{ x: 60, y: 20 }
		];
		const [blocker] = addDrawn(EMPTY_ROOM_MAP, l, square).blockers;
		expect(blocker).toMatchObject({ shape: 'drawn', at: { x: 75, y: 25 }, width: 30, depth: 30 });
		const drawnBack = blockerCorners(blocker, square);
		drawnBack.forEach((p, i) => {
			expect(p.x).toBeCloseTo(l[i].x, 5);
			expect(p.y).toBeCloseTo(l[i].y, 5);
		});
	});

	it('keeps a moved corner’s edge from the corner before on a 15° step', () => {
		const tri = [
			{ x: 20, y: 20 },
			{ x: 60, y: 20 },
			{ x: 40, y: 60 }
		];
		const map = addDrawn(EMPTY_ROOM_MAP, tri, wide);
		const moved = moveCorner(map, 'b1', 1, { x: 60, y: 23 }, wide);
		const [a, b] = blockerCorners(moved.blockers[0], wide);
		expect(angle(a, b)).toBeCloseTo(0, 6);
	});
});

describe('a saved room map', () => {
	it('reads back what it wrote, as a game’s layout too', () => {
		let map = addSpot(EMPTY_ROOM_MAP, { x: 30, y: 70 }, 2);
		map = nameSpot(map, 's1', 'Armchair');
		map = turnBlocker(addBlocker(map, 'round', { x: 40, y: 40 }), 'b1', 45);
		map = addDrawn(
			map,
			[
				{ x: 10, y: 10 },
				{ x: 20, y: 10 },
				{ x: 20, y: 20 }
			],
			square
		);
		const json = JSON.parse(JSON.stringify(map));
		expect(parseRoomMap(json)).toEqual(map);
		expect(parseSeatLayout(JSON.parse(JSON.stringify(inRoom(map)))).map).toEqual(map);
	});

	it('drops what it cannot read, and a second spot for the same seat', () => {
		const map = parseRoomMap({
			spots: [
				{ id: 's1', seat: 1, at: { x: 10, y: 10 } },
				{ id: 's2', seat: 1, at: { x: 20, y: 10 } },
				{ id: 's3', seat: 0, at: { x: 20, y: 10 } },
				{ id: 's4', seat: 2 }
			],
			blockers: [
				{ id: 'b1', shape: 'star', at: { x: 1, y: 1 }, width: 5, depth: 5 },
				{ id: 'b2', shape: 'drawn', at: { x: 1, y: 1 }, corners: [{ x: 0, y: 0 }] },
				{ id: 'b3', shape: 'box', at: { x: 150, y: 1 }, width: 1, depth: 500, turn: 50 }
			]
		});
		expect(map.spots.map((s) => s.id)).toEqual(['s1']);
		expect(map.blockers).toEqual([
			{ id: 'b3', shape: 'box', at: { x: 100, y: 1 }, width: 4, depth: 100, turn: 45 }
		]);
		// A map saved by an earlier build reads as none.
		expect(parseRoomMap({ pieces: [{ id: 'p1', kind: 'couch' }] })).toEqual(EMPTY_ROOM_MAP);
	});
});

// Trevor, 2026-12-25: a couch is moved mid-game, with everyone on it.
describe('moving a couch', () => {
	const two = [
		{ id: 'a', seat: 1, at: { x: 20, y: 20 }, name: 'Couch' },
		{ id: 'b', seat: 2, at: { x: 40, y: 30 }, name: 'Couch' },
		{ id: 'c', seat: 3, at: { x: 80, y: 80 } }
	];
	const at = (by: { x: number; y: number }) =>
		moveGroup({ spots: two, blockers: [] }, 'Couch', by).spots.map((s) => [s.at.x, s.at.y]);

	it('moves its seats together, and no others', () => {
		expect(at({ x: 10, y: 5 })).toEqual([
			[30, 25],
			[50, 35],
			[80, 80]
		]);
	});

	it('stops as one at the edge of the board', () => {
		expect(at({ x: 90, y: -90 })).toEqual([
			[74, 6],
			[94, 16],
			[80, 80]
		]);
	});
});
