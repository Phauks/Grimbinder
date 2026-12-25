import { describe, expect, it } from 'vitest';
import { addBlocker, addSpot, EMPTY_ROOM_MAP } from './room-map.ts';
import {
	choose,
	chosenRoom,
	freshRoomId,
	newRoomNumber,
	NO_ROOMS,
	parseRooms,
	withoutRoom,
	withRoom,
	type Room
} from './rooms.ts';

// Trevor, 2026-12-19: "room map needs to allow building and configuring multiple rooms".
const room = (id: string, name = id, seats = 8): Room => ({ id, name, seats, map: EMPTY_ROOM_MAP });

describe('rooms', () => {
	it('offers the first room built until another is picked, or None', () => {
		let list = withRoom(NO_ROOMS, room('a'));
		list = withRoom(list, room('b'));
		expect(chosenRoom(list)?.id).toBe('a');
		list = choose(list, 'b');
		expect(chosenRoom(list)?.id).toBe('b');
		list = choose(list, null);
		expect(chosenRoom(list)).toBeUndefined();
		// None picked stays None when another room is built.
		expect(chosenRoom(withRoom(list, room('c')))).toBeUndefined();
		// A room that isn't there is None.
		expect(choose(list, 'gone').chosen).toBeNull();
	});

	it('replaces a room in place, and a deleted room offered first hands over to the next', () => {
		let list = withRoom(withRoom(NO_ROOMS, room('a')), room('b'));
		list = withRoom(list, room('a', 'Living room', 30));
		expect(list.rooms.map((r) => r.name)).toEqual(['Living room', 'b']);
		expect(list.rooms[0].seats).toBe(20);
		list = withoutRoom(list, 'a');
		expect(chosenRoom(list)?.id).toBe('b');
		expect(withoutRoom(list, 'b')).toEqual({ rooms: [] });
	});

	it('reads back what it keeps, and leaves out what it cannot read', () => {
		const spots = addBlocker(addSpot(EMPTY_ROOM_MAP, { x: 20, y: 30 }, 3), 'round');
		const map = { ...spots, seats: 8 };
		const list = choose(withRoom(withRoom(NO_ROOMS, room('a')), { ...room('b'), map }), 'b');
		expect(parseRooms(JSON.parse(JSON.stringify(list)))).toEqual(list);
		// A map that doesn't say how many it was arranged for is for the seats its room shows.
		expect(parseRooms({ rooms: [{ ...room('b'), map: spots }] }).rooms[0].map).toEqual(map);
		expect(
			parseRooms({
				rooms: [{ id: 'a', name: 7, seats: 2 }, { name: 'no id' }, { id: 'a' }, null],
				chosen: 'gone'
			})
		).toEqual({ rooms: [{ id: 'a', name: '', seats: 5, map: EMPTY_ROOM_MAP }] });
		expect(parseRooms('nonsense')).toEqual(NO_ROOMS);
	});

	it('names a new room with the lowest free number, and gives it an id no room has', () => {
		const named = (n: number) => `Room ${n}`;
		const list = withRoom(withRoom(NO_ROOMS, room('a', 'Room 1')), room('b', 'Room 3'));
		expect(newRoomNumber(list, named)).toBe(2);
		const ids = ['a-', 'b', 'c'];
		expect(freshRoomId(list, () => ids.shift()!)).toBe('c');
	});
});
