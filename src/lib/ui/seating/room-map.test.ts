import { describe, expect, it } from 'vitest';
import {
	addPiece,
	allPlaces,
	EMPTY_ROOM_MAP,
	movePiece,
	namePiece,
	parseRoomMap,
	pieceSize,
	placePoints,
	removePiece,
	turnPiece,
	withPlaces,
	type RoomMap
} from './room-map.ts';
import {
	canSpread,
	DEFAULT_SEAT_LAYOUT,
	followSeating,
	fromRoomCarry,
	isDefaultLayout,
	onRing,
	parseRoomCarry,
	parseSeatLayout,
	roomCarry,
	seatPoints,
	seatTokenSize,
	sitsPlaced,
	spreadEvenly,
	swapPlaces,
	withMap,
	withPlaced,
	withSit
} from './seat-layout.ts';

const square = { width: 400, height: 400 };
const wide = { width: 800, height: 400 };
const couch = (map: RoomMap = EMPTY_ROOM_MAP) => addPiece(map, 'couch', { x: 50, y: 20 });

describe('room map pieces', () => {
	it('adds a couch with three places and the next free id', () => {
		const map = couch();
		expect(map.pieces).toEqual([
			{ id: 'p1', kind: 'couch', at: { x: 50, y: 20 }, turn: 0, places: 3 }
		]);
		expect(addPiece(map, 'chair').pieces[1]).toMatchObject({ id: 'p2', kind: 'chair', places: 1 });
		expect(addPiece(map, 'table').pieces[1].places).toBe(0);
	});

	it('runs a couch’s places left to right along it, facing down the board', () => {
		const [a, b, c] = placePoints(couch().pieces[0], square);
		expect(a.x).toBeLessThan(b.x);
		expect(b.x).toBeCloseTo(50);
		expect(c.x).toBeGreaterThan(b.x);
		expect(a.y).toBeCloseTo(b.y);
	});

	it('runs the places of a couch turned to face up from right to left: still clockwise', () => {
		let map = couch();
		for (let i = 0; i < 4; i++) map = turnPiece(map, 'p1');
		expect(map.pieces[0].turn).toBe(180);
		const [a, , c] = placePoints(map.pieces[0], square);
		expect(a.x).toBeGreaterThan(c.x);
	});

	it('keeps a piece’s shape on a wide board, sized by the shorter side', () => {
		const [a, b] = placePoints(couch().pieces[0], wide);
		const [sa, sb] = placePoints(couch().pieces[0], square);
		// Half as far apart in % on a board twice as wide: the same distance in pixels.
		expect(b.x - a.x).toBeCloseTo((sb.x - sa.x) / 2);
	});

	it('turns in steps of 45 degrees and comes back round', () => {
		let map = couch();
		for (let i = 0; i < 8; i++) map = turnPiece(map, 'p1');
		expect(map.pieces[0].turn).toBe(0);
	});

	it('gives a couch 2 to 5 places, and other pieces keep theirs', () => {
		const map = addPiece(couch(), 'chair');
		expect(withPlaces(map, 'p1', 9).pieces[0].places).toBe(5);
		expect(withPlaces(map, 'p1', 1).pieces[0].places).toBe(2);
		expect(withPlaces(map, 'p2', 4).pieces[1].places).toBe(1);
		expect(pieceSize({ kind: 'couch', places: 4 }).width).toBeGreaterThan(
			pieceSize({ kind: 'couch', places: 3 }).width
		);
	});

	it('names a piece, trimmed, and an empty name takes it away', () => {
		const named = namePiece(couch(), 'p1', '  Black couch ');
		expect(named.pieces[0].name).toBe('Black couch');
		expect(namePiece(named, 'p1', ' ').pieces[0]).not.toHaveProperty('name');
	});

	it('moves a piece, kept on the board, and removes it', () => {
		expect(movePiece(couch(), 'p1', { x: 120, y: -4 }).pieces[0].at).toEqual({ x: 100, y: 0 });
		expect(removePiece(couch(), 'p1')).toEqual({ pieces: [] });
	});

	it('lists every place piece by piece', () => {
		const map = addPiece(couch(), 'armchair', { x: 80, y: 50 });
		expect(allPlaces(map, square).map(({ piece, place }) => `${piece}.${place}`)).toEqual([
			'p1.0',
			'p1.1',
			'p1.2',
			'p2.0'
		]);
	});

	it('reads a saved map, dropping what is not valid', () => {
		expect(
			parseRoomMap({
				pieces: [
					{ id: 'p1', kind: 'couch', at: { x: 10, y: 10 }, turn: 100, places: 12, name: 'Sofa' },
					{ id: 'p1', kind: 'chair', at: { x: 1, y: 1 } },
					{ id: 'p2', kind: 'bed', at: { x: 1, y: 1 } },
					{ id: 'p3', kind: 'chair' }
				]
			})
		).toEqual({
			pieces: [{ id: 'p1', kind: 'couch', at: { x: 10, y: 10 }, turn: 90, places: 5, name: 'Sofa' }]
		});
		expect(parseRoomMap('nonsense')).toEqual(EMPTY_ROOM_MAP);
	});
});

describe('seats on the room map', () => {
	const seats = ['a', 'b', 'c', 'd'];
	const mapped = { ...DEFAULT_SEAT_LAYOUT, map: couch() };

	it('draws a seat in its place, and moves it with its piece', () => {
		const layout = withSit(mapped, 'b', { piece: 'p1', place: 0 });
		const [, b] = seatPoints(seats, layout, square);
		expect(b).toEqual(placePoints(layout.map.pieces[0], square)[0]);
		const moved = withMap(layout, movePiece(layout.map, 'p1', { x: 50, y: 70 }), square);
		expect(seatPoints(seats, moved, square)[1].y).toBeGreaterThan(b.y);
		expect(onRing(layout, 'b')).toBe(false);
	});

	it('puts whoever sat in a place back on the ring when another seat takes it', () => {
		const one = withSit(mapped, 'a', { piece: 'p1', place: 1 });
		const two = withSit(one, 'b', { piece: 'p1', place: 1 });
		expect(two.sits).toEqual({ b: { piece: 'p1', place: 1 } });
	});

	it('takes a seat off the map when it is placed by hand, and off its hand place when it sits', () => {
		const sat = withSit(withPlaced(mapped, 'a', { x: 30, y: 30 }), 'a', { piece: 'p1', place: 0 });
		expect(sat.placed).toEqual({});
		expect(withPlaced(sat, 'a', { x: 30, y: 30 }).sits).toEqual({});
	});

	it('ignores a place the map does not have', () => {
		expect(withSit(mapped, 'a', { piece: 'p1', place: 3 })).toBe(mapped);
		expect(withSit(mapped, 'a', { piece: 'p9', place: 0 })).toBe(mapped);
	});

	it('keeps a seat where it was drawn when its place goes', () => {
		const layout = withSit(mapped, 'c', { piece: 'p1', place: 2 });
		const was = seatPoints(seats, layout, square)[2];
		const fewer = withMap(layout, withPlaces(layout.map, 'p1', 2), square);
		expect(fewer.sits).toEqual({});
		expect(fewer.placed.c.x).toBeCloseTo(was.x, 0);
		const gone = withMap(layout, removePiece(layout.map, 'p1'), square);
		expect(gone.placed.c.y).toBeCloseTo(was.y, 0);
	});

	it('swaps places with a swap, and follows a rotation', () => {
		const layout = withSit(mapped, 'a', { piece: 'p1', place: 0 });
		expect(swapPlaces(layout, 'a', 'b').sits).toEqual({ b: { piece: 'p1', place: 0 } });
		expect(followSeating(layout, ['a', 'b', 'c', 'd'], ['d', 'a', 'b', 'c']).sits).toEqual({
			d: { piece: 'p1', place: 0 }
		});
	});

	it('sends everyone back to the ring on Distribute, keeping the furniture', () => {
		const layout = withSit(mapped, 'a', { piece: 'p1', place: 0 });
		expect(canSpread(layout)).toBe(true);
		const spread = spreadEvenly(layout);
		expect(spread.sits).toEqual({});
		expect(spread.map).toBe(layout.map);
		expect(canSpread(spread)).toBe(false);
		expect(isDefaultLayout(spread)).toBe(false);
	});

	it('sizes tokens to fit the places once anyone sits on the map', () => {
		const free = seatTokenSize(seats, mapped, square);
		const sat = seatTokenSize(seats, withSit(mapped, 'a', { piece: 'p1', place: 0 }), square);
		expect(sat).toBeLessThan(free);
		// A place is 15 hundredths of the shorter side; never below the 44px tap target.
		expect(sat).toBe(Math.max(44, Math.round(0.15 * 400 * 0.85)));
	});

	it('places seated seats by hand for a screen without furniture', () => {
		const layout = withSit(mapped, 'a', { piece: 'p1', place: 0 });
		const flat = sitsPlaced(layout, 2);
		expect(flat.sits).toEqual({});
		expect(flat.placed.a.x).toBeCloseTo(seatPoints(seats, layout, wide)[0].x, 0);
	});

	it('reads a saved layout with its map, dropping places the map does not have', () => {
		const saved = JSON.parse(
			JSON.stringify(
				withSit(withSit(mapped, 'a', { piece: 'p1', place: 0 }), 'b', { piece: 'p1', place: 2 })
			)
		);
		saved.sits.c = { piece: 'p7', place: 0 };
		const read = parseSeatLayout(saved);
		expect(read.map).toEqual(mapped.map);
		expect(read.sits).toEqual({
			a: { piece: 'p1', place: 0 },
			b: { piece: 'p1', place: 2 }
		});
	});

	it('carries the map to the next game, each seat back in its place by seating order', () => {
		const sat = withSit(withSit(mapped, 'a', { piece: 'p1', place: 2 }), 'c', {
			piece: 'p1',
			place: 0
		});
		const carry = parseRoomCarry(JSON.parse(JSON.stringify(roomCarry(sat, ['a', 'b', 'c']))));
		const next = fromRoomCarry(carry, ['x', 'y', 'z', 'w']);
		expect(next.map).toEqual(mapped.map);
		expect(next.sits).toEqual({ x: { piece: 'p1', place: 2 }, z: { piece: 'p1', place: 0 } });
		expect(next.placed).toEqual({});
	});

	it('carries what it can read, and a smaller table leaves the rest of the map empty', () => {
		const carry = parseRoomCarry({
			map: mapped.map,
			sitting: [
				{ piece: 'p1', place: 1 },
				{ piece: 'p9', place: 0 },
				'junk',
				{ piece: 'p1', place: 0 }
			]
		});
		expect(carry.sitting).toEqual([
			{ piece: 'p1', place: 1 },
			null,
			null,
			{ piece: 'p1', place: 0 }
		]);
		expect(fromRoomCarry(carry, ['x', 'y']).sits).toEqual({ x: { piece: 'p1', place: 1 } });
		expect(parseRoomCarry('nonsense')).toEqual({ map: EMPTY_ROOM_MAP, sitting: [] });
	});
});
