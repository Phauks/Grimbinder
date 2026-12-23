/**
 * The rooms built on this device (Trevor, 2026-12-19: "room map needs to allow building and
 * configuring multiple rooms"; option B, a Rooms page of cards). Each room has a name, how
 * many seats it is laid out for, and its own room map (`room-map.ts`). New game picks one of
 * them, or None. Pure functions over the stored list; the store is `rooms` in
 * `features/board/device-notes.ts`.
 */
import { parseRoomMap, type RoomMap } from './room-map.ts';

export const MIN_ROOM_SEATS = 5;
export const MAX_ROOM_SEATS = 20;
/** The seats a new room is laid out for. */
export const NEW_ROOM_SEATS = 8;
const NAME_MAX = 60;

export interface Room {
	id: string;
	name: string;
	/** How many seats the room's page lays out; spots for more seats stay on the map. */
	seats: number;
	map: RoomMap;
}

export interface RoomList {
	rooms: readonly Room[];
	/**
	 * The room New game offers first: the one picked last, or the first room built. Null
	 * when None was picked; left out before anything was picked or built.
	 */
	chosen?: string | null;
}

export const NO_ROOMS: RoomList = { rooms: [] };

const clampSeats = (n: number) => Math.min(MAX_ROOM_SEATS, Math.max(MIN_ROOM_SEATS, Math.round(n)));

/** The seats a room is laid out for: enough for every spot on its map, at least `seats`. */
export function seatsFor(map: RoomMap, seats = NEW_ROOM_SEATS): number {
	return clampSeats(Math.max(seats, ...map.spots.map((s) => s.seat)));
}

/** Seats 1 to `seats` of a room with no game in it, in seating order. */
export const roomSeating = (seats: number): string[] =>
	Array.from({ length: seats }, (_, i) => `seat-${i + 1}`);

function parseRoom(value: unknown): Room | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const raw = value as Record<string, unknown>;
	if (typeof raw.id !== 'string' || !raw.id) return undefined;
	const seats = typeof raw.seats === 'number' && Number.isFinite(raw.seats) ? raw.seats : 0;
	return {
		id: raw.id,
		name: typeof raw.name === 'string' ? raw.name.slice(0, NAME_MAX) : '',
		seats: clampSeats(seats),
		map: parseRoomMap(raw.map)
	};
}

/** The stored list, anything unreadable left out. */
export function parseRooms(value: unknown): RoomList {
	if (typeof value !== 'object' || value === null) return NO_ROOMS;
	const raw = value as Record<string, unknown>;
	const rooms: Room[] = [];
	for (const item of Array.isArray(raw.rooms) ? raw.rooms : []) {
		const room = parseRoom(item);
		if (room && !rooms.some((r) => r.id === room.id)) rooms.push(room);
	}
	const chosen =
		raw.chosen === null
			? null
			: typeof raw.chosen === 'string' && rooms.some((r) => r.id === raw.chosen)
				? raw.chosen
				: undefined;
	return chosen === undefined ? { rooms } : { rooms, chosen };
}

/** The room New game offers first, if it is still there. */
export function chosenRoom(list: RoomList): Room | undefined {
	return list.chosen ? list.rooms.find((r) => r.id === list.chosen) : undefined;
}

/**
 * `room` kept in the list, in place of the room with its id or after the others. The first
 * room built while nothing was picked is the one New game offers.
 */
export function withRoom(list: RoomList, room: Room): RoomList {
	const at = list.rooms.findIndex((r) => r.id === room.id);
	const fixed = { ...room, name: room.name.slice(0, NAME_MAX), seats: clampSeats(room.seats) };
	const rooms = at < 0 ? [...list.rooms, fixed] : list.rooms.map((r, i) => (i === at ? fixed : r));
	return { ...list, rooms, ...(list.chosen === undefined ? { chosen: room.id } : {}) };
}

/** The list without the room `id`; if New game offered it, it offers the first room left. */
export function withoutRoom(list: RoomList, id: string): RoomList {
	const rooms = list.rooms.filter((r) => r.id !== id);
	if (list.chosen !== id) return { ...list, rooms };
	return rooms.length ? { rooms, chosen: rooms[0].id } : { rooms };
}

/** New game's pick: a room, or None (null). */
export function choose(list: RoomList, id: string | null): RoomList {
	return { ...list, chosen: id && list.rooms.some((r) => r.id === id) ? id : null };
}

/** An id no room in `list` has, from `random` (a fresh random string each call). */
export function freshRoomId(list: RoomList, random: () => string): string {
	for (;;) {
		const id = random()
			.replace(/[^a-z0-9]/gi, '')
			.slice(0, 10);
		if (id && !list.rooms.some((r) => r.id === id)) return id;
	}
}

/** "Room 3": the lowest number no room is named with, for a new room. */
export function newRoomNumber(list: RoomList, named: (n: number) => string): number {
	const n = list.rooms.length + 1;
	for (let i = 1; i <= n; i++) {
		if (!list.rooms.some((r) => r.name === named(i))) return i;
	}
	return n;
}
