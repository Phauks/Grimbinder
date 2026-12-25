import { describe, expect, it } from 'vitest';
import { arrangedFor, canFollow, follow, mapFor, setEach } from './room-counts.ts';
import {
	addSpot,
	moveSpot,
	parseRoomMap,
	ROOM_TEMPLATES,
	roomFrom,
	type RoomMap
} from './room-map.ts';
import { laidOut, PICTURE_BOARD } from './room-templates.ts';

// Trevor, 2026-12-25: "Allow for autogrow or different counts for number player change".
const COUNTS = Array.from({ length: 16 }, (_, i) => i + 5);
const at = (map: RoomMap, seat: number) => map.spots.find((s) => s.seat === seat)!.at;
/** The living room for 8, with seat 4 moved. */
const eight = (() => {
	const laid = laidOut(roomFrom('living'), 8, PICTURE_BOARD);
	return moveSpot(laid, laid.spots[3].id, { x: 80, y: 40 });
})();

describe('a room that grows to fit', () => {
	it.each(ROOM_TEMPLATES)('%s, once changed, has a place apart for each of 5 to 20', (template) => {
		for (const from of [5, 8, 12, 20]) {
			const laid = laidOut(roomFrom(template), from, PICTURE_BOARD);
			const room = moveSpot(laid, laid.spots[0].id, laid.spots[0].at);
			for (const n of COUNTS) {
				const { spots, blockers } = mapFor(room, n, PICTURE_BOARD);
				const what = `${from} to ${n}`;
				expect(
					spots.map((s) => s.seat),
					what
				).toEqual(Array.from({ length: n }, (_, i) => i + 1));
				expect(new Set(spots.map((s) => s.id)).size, what).toBe(n);
				expect(blockers, what).toBe(room.blockers);
				spots.forEach((s, i) => {
					for (const o of spots.slice(i + 1))
						expect(
							Math.hypot((s.at.x - o.at.x) * 1.6, s.at.y - o.at.y),
							`${what}, ${s.seat} and ${o.seat}`
						).toBeGreaterThan(4);
				});
			}
		}
	});

	it('is as it was arranged for its own number, and keeps what was moved for one more', () => {
		expect(mapFor(eight, 8, PICTURE_BOARD)).toBe(eight);
		const nine = mapFor(eight, 9, PICTURE_BOARD);
		expect(nine.seats).toBe(9);
		for (const spot of eight.spots) expect(nine.spots.map((s) => s.at)).toContainEqual(spot.at);
	});

	it('puts a seat added between two on a couch on the couch', () => {
		const room: RoomMap = {
			seats: 4,
			blockers: [],
			spots: [
				{ id: 'a', seat: 1, at: { x: 10, y: 10 }, name: 'Couch' },
				{ id: 'b', seat: 2, at: { x: 90, y: 10 }, name: 'Couch' },
				{ id: 'c', seat: 3, at: { x: 90, y: 60 } },
				{ id: 'd', seat: 4, at: { x: 10, y: 60 } }
			]
		};
		expect(mapFor(room, 5, { width: 100, height: 100 }).spots[1]).toMatchObject({
			seat: 2,
			name: 'Couch'
		});
	});

	it('puts an added seat beside a table, never on it', () => {
		const laid = laidOut(roomFrom('long'), 6, PICTURE_BOARD);
		const room = moveSpot(laid, laid.spots[0].id, { x: 20, y: 20 });
		const [table] = room.blockers;
		for (const n of [7, 8, 9, 10]) {
			for (const { at: p, seat } of mapFor(room, n, PICTURE_BOARD).spots) {
				const beside =
					Math.abs(p.x - table.at.x) * 1.6 > table.width / 2 ||
					Math.abs(p.y - table.at.y) > table.depth / 2;
				expect(beside, `seat ${seat} of ${n}`).toBe(true);
			}
		}
	});

	it('leaves a room with only some seats placed as it is', () => {
		const some = { ...addSpot({ spots: [], blockers: [] }, { x: 20, y: 20 }, 3), seats: 8 };
		expect(mapFor(some, 12, PICTURE_BOARD).spots).toEqual(some.spots);
	});

	it('keeps a spot put there for one more player', () => {
		const more = addSpot(eight, { x: 50, y: 50 }, 9);
		expect(at(mapFor(more, 9, PICTURE_BOARD), 9)).toEqual({ x: 50, y: 50 });
	});
});

describe('a room with each number arranged on its own', () => {
	const each = setEach(eight, true, 8);
	/** Seat 1 moved at 12 players. */
	const both = (() => {
		const twelve = mapFor(each, 12, PICTURE_BOARD);
		return moveSpot(twelve, twelve.spots[0].id, { x: 30, y: 30 });
	})();

	it('keeps what is moved for one number for that number alone', () => {
		expect(arrangedFor(both).toSorted((a, b) => a - b)).toEqual([8, 12]);
		expect(at(mapFor(both, 12, PICTURE_BOARD), 1)).toEqual({ x: 30, y: 30 });
		expect(mapFor(both, 8, PICTURE_BOARD).spots).toEqual(eight.spots);
	});

	it('has any other number follow the closest one arranged, the bigger of two as close', () => {
		expect(at(mapFor(both, 13, PICTURE_BOARD), 1)).toEqual({ x: 30, y: 30 });
		expect(mapFor(both, 9, PICTURE_BOARD).spots).toEqual(mapFor(eight, 9, PICTURE_BOARD).spots);
		const ten = mapFor(both, 10, PICTURE_BOARD);
		expect(ten.spots).toEqual(mapFor(setEach(both, false, 12), 10, PICTURE_BOARD).spots);
	});

	it('can go back to following, unless it is the only one arranged', () => {
		expect(canFollow(both, 12)).toBe(true);
		expect(canFollow(both, 9)).toBe(false);
		expect(canFollow(each, 8)).toBe(false);
		const back = follow(both, 12);
		expect(arrangedFor(back)).toEqual([8]);
		expect(mapFor(back, 12, PICTURE_BOARD).spots).toEqual(mapFor(eight, 12, PICTURE_BOARD).spots);
	});

	it('grows the one shown when turned off, and has the others again when turned back on', () => {
		const grown = setEach(both, false, 8);
		expect(arrangedFor(grown)).toEqual([]);
		expect(mapFor(grown, 8, PICTURE_BOARD).spots).toEqual(eight.spots);
		const again = setEach(grown, true, 8);
		expect(at(mapFor(again, 12, PICTURE_BOARD), 1)).toEqual({ x: 30, y: 30 });
	});

	it('is read back as it was kept', () => {
		// Reading rounds places to a tenth, so what is read is what it reads again.
		const read = parseRoomMap(JSON.parse(JSON.stringify(both)));
		expect(arrangedFor(read)).toEqual(arrangedFor(both));
		expect(at(mapFor(read, 12, PICTURE_BOARD), 1)).toEqual({ x: 30, y: 30 });
		expect(parseRoomMap(JSON.parse(JSON.stringify(read)))).toEqual(read);
		const template = setEach(roomFrom('long'), true, 8);
		expect(parseRoomMap(JSON.parse(JSON.stringify(template)))).toEqual(template);
		expect(laidOut(template, 6, PICTURE_BOARD)).toMatchObject({ each: true, seats: 6 });
	});
});
