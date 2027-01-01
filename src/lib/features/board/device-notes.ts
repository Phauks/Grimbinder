/**
 * Small things the grimoire keeps on this device, outside the game's event log:
 * - where seats are drawn on this screen (oval or circle, gaps, seats placed by hand). The
 *   seating order is game state; how it is laid out on one device is not.
 *
 * All live in localStorage with a version in the key, and anything unreadable is ignored.
 */
import { inPlace } from '#lib/ui/storage-slot.ts';
import type { GameId } from '#lib/core/model/index.ts';
import {
	DEFAULT_SEAT_LAYOUT,
	inRoom,
	isDefaultLayout,
	parseSeatLayout,
	type SeatLayout,
	type SeatPoint
} from '#lib/ui/seating/seat-layout.ts';
import { EMPTY_ROOM_MAP, isEmptyMap, type RoomMap } from '#lib/ui/seating/room-map.ts';
import {
	choose,
	chosenRoom,
	freshRoomId,
	NEW_ROOM_SEATS,
	NO_ROOMS,
	parseRooms,
	withoutRoom,
	withRoom,
	type Room,
	type RoomList
} from '#lib/ui/seating/rooms.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

/**
 * Earlier builds kept names used before on this device, offered when naming a seat. Only the
 * room's phones are offered now (Trevor, 2026-10-26), so the old list is removed.
 */
const OLD_NAMES_KEY = 'grim-games:player-names:v1';
const FLIPPED_PREFIX = 'grim-games:upside-down:v1:';
const LAYOUT_KEY = (gameId: GameId) => `grim-games:seat-layout:v1:${gameId}`;
const END_DISMISSED_KEY = (gameId: GameId) => `grim-games:game-end-dismissed:v1:${gameId}`;

function readList(key: string): string[] {
	try {
		const raw: unknown = JSON.parse(globalThis.localStorage?.getItem(inPlace(key)) ?? '[]');
		return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
	} catch {
		return [];
	}
}

function writeList(key: string, list: readonly string[]): void {
	try {
		if (list.length === 0) globalThis.localStorage?.removeItem(inPlace(key));
		else globalThis.localStorage?.setItem(inPlace(key), JSON.stringify(list));
	} catch {
		// Storage full or blocked: suggestions are a convenience.
	}
}

/**
 * Names to suggest while typing: names from `list` starting with what is typed (then
 * containing it), each once, leaving out names already on another seat.
 */
export function suggestNames(
	list: readonly string[],
	typed: string,
	taken: readonly string[],
	limit = 6
): string[] {
	const query = typed.trim().toLocaleLowerCase();
	const used = new Set(taken.map((n) => n.toLocaleLowerCase()));
	const open = list.filter((n, i) => {
		const key = n.toLocaleLowerCase();
		const first = list.findIndex((m) => m.toLocaleLowerCase() === key) === i;
		return first && !used.has(key) && key !== query;
	});
	const starts = open.filter((n) => n.toLocaleLowerCase().startsWith(query));
	const contains = query
		? open.filter((n) => !starts.includes(n) && n.toLocaleLowerCase().includes(query))
		: [];
	return [...starts, ...contains].slice(0, limit);
}

/** Removes the names list earlier builds kept. */
export function forgetPastNames(): void {
	writeList(OLD_NAMES_KEY, []);
}

/**
 * Earlier builds kept a device-only "upside down" mark per seat. An upside-down token means
 * the player's alignment changed, which the seat's alignment now shows, so the old marks are
 * removed without touching any alignment.
 */
export function forgetUpsideDownMarks(): void {
	try {
		const storage = globalThis.localStorage;
		if (!storage) return;
		const old = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(
			(key): key is string => key?.startsWith(inPlace(FLIPPED_PREFIX)) ?? false
		);
		for (const key of old) storage.removeItem(key);
	} catch {
		// Storage blocked: the old marks are unused anyway.
	}
}

/** Where this device draws each game's seats. */
export const seatLayouts = {
	read(gameId: GameId): SeatLayout {
		try {
			const raw = globalThis.localStorage?.getItem(inPlace(LAYOUT_KEY(gameId)));
			return raw ? parseSeatLayout(JSON.parse(raw)) : DEFAULT_SEAT_LAYOUT;
		} catch {
			return DEFAULT_SEAT_LAYOUT;
		}
	},
	write(gameId: GameId, layout: SeatLayout): void {
		try {
			if (isDefaultLayout(layout)) globalThis.localStorage?.removeItem(inPlace(LAYOUT_KEY(gameId)));
			else globalThis.localStorage?.setItem(inPlace(LAYOUT_KEY(gameId)), JSON.stringify(layout));
		} catch {
			// Storage full or blocked: the layout lasts until the page is closed.
		}
	},
	forget(gameId: GameId): void {
		this.write(gameId, DEFAULT_SEAT_LAYOUT);
		rooms.forgetGame(gameId);
	}
};

export const ROOMS_KEY = 'grim-games:rooms:v1';
const GAME_ROOM_KEY = (gameId: GameId) => `grim-games:game-room:v1:${gameId}`;

function writeRooms(list: RoomList): void {
	// Storage full or blocked: the change lasts until the page is closed.
	writeStored(ROOMS_KEY, !list.rooms.length && list.chosen === undefined ? undefined : list);
}

/**
 * The rooms built on this device (Trevor, 2026-12-19: "building and configuring multiple
 * rooms"), the one New game offers first, and which room each game started in, so a room
 * arranged in a game's Seating is kept in that room.
 */
export const rooms = {
	/** Read fresh each time: the Rooms page, a room's page and New game each read it. */
	read(): RoomList {
		const raw = readStored(ROOMS_KEY);
		return raw ? parseRooms(raw) : NO_ROOMS;
	},
	get(id: string): Room | undefined {
		return this.read().rooms.find((r) => r.id === id);
	},
	/**
	 * The account's rooms (library/library-items-sync.svelte.ts). This device's pick stays;
	 * before one was made, New game offers the first room, as it does the first one built.
	 */
	show(list: Room[]): void {
		const { chosen = list[0]?.id } = this.read();
		writeRooms(chosen === undefined ? { rooms: list } : { rooms: list, chosen });
	},
	/** Keeps `room`, a new one or one already in the list. */
	save(room: Room): void {
		writeRooms(withRoom(this.read(), room));
	},
	/** A new room named `name` with an empty map, kept and returned. */
	add(name: string, map: RoomMap = EMPTY_ROOM_MAP, seats = NEW_ROOM_SEATS): Room {
		const list = this.read();
		const room = {
			id: freshRoomId(list, () => globalThis.crypto.randomUUID()),
			name,
			seats,
			map
		};
		writeRooms(withRoom(list, room));
		return room;
	},
	remove(id: string): void {
		writeRooms(withoutRoom(this.read(), id));
	},
	/** New game's pick, offered first next time: a room's id, or null for None. */
	choose(id: string | null): void {
		writeRooms(choose(this.read(), id));
	},
	/** The room New game offers first, if any. */
	chosen(): Room | undefined {
		return chosenRoom(this.read());
	},
	/** The room the game `gameId` started in on this device, if it is still kept. */
	ofGame(gameId: GameId): Room | undefined {
		try {
			const id = globalThis.localStorage?.getItem(inPlace(GAME_ROOM_KEY(gameId)));
			return id ? this.get(id) : undefined;
		} catch {
			return undefined;
		}
	},
	/** Starts the new game `gameId` in the room `id`, each seat with a spot on it. */
	startIn(gameId: GameId, id: string): void {
		const room = this.get(id);
		if (!room) return;
		seatLayouts.write(gameId, inRoom(room.map));
		this.setGame(gameId, room.id);
	},
	/** The game `gameId` is played in the room `id` from now on. */
	setGame(gameId: GameId, id: string): void {
		try {
			globalThis.localStorage?.setItem(inPlace(GAME_ROOM_KEY(gameId)), id);
		} catch {
			// Storage blocked: changes made in the game stay with the game.
		}
	},
	/**
	 * Keeps a map arranged in the game `gameId` in the room it started in. A game with none
	 * gets a new room, `name`, once its map has anything on it, and New game offers that room.
	 */
	keepFromGame(gameId: GameId, map: RoomMap, seats: number, name: () => string): void {
		const room = this.ofGame(gameId);
		if (room) {
			this.save({ ...room, map, seats });
			return;
		}
		if (isEmptyMap(map)) return;
		const made = this.add(name(), map, seats);
		this.choose(made.id);
		this.setGame(gameId, made.id);
	},
	forgetGame(gameId: GameId): void {
		try {
			globalThis.localStorage?.removeItem(inPlace(GAME_ROOM_KEY(gameId)));
		} catch {
			// Storage blocked: nothing was kept.
		}
	}
};

const SPOTS_KEY = (gameId: GameId) => `grim-games:reminder-spots:v1:${gameId}`;

/**
 * Where reminders were dropped on this device, by reminder id, in % of the board, for
 * reminders that stay where they are dropped (board looks, Trevor 2026-10-17).
 */
export const reminderSpots = {
	read(gameId: GameId): Record<string, SeatPoint> {
		try {
			return parseReminderSpots(
				JSON.parse(globalThis.localStorage?.getItem(inPlace(SPOTS_KEY(gameId))) ?? '{}')
			);
		} catch {
			return {};
		}
	},
	write(gameId: GameId, spots: Readonly<Record<string, SeatPoint>>): void {
		try {
			if (Object.keys(spots).length === 0)
				globalThis.localStorage?.removeItem(inPlace(SPOTS_KEY(gameId)));
			else globalThis.localStorage?.setItem(inPlace(SPOTS_KEY(gameId)), JSON.stringify(spots));
		} catch {
			// Storage full or blocked: the spots last until the page is closed.
		}
	}
};

/** Reminder spots as stored or sent (the view-only link); anything malformed is left out. */
export function parseReminderSpots(raw: unknown): Record<string, SeatPoint> {
	if (!raw || typeof raw !== 'object') return {};
	const out: Record<string, SeatPoint> = {};
	for (const [id, p] of Object.entries(raw as Record<string, unknown>)) {
		const { x, y } = (p ?? {}) as Record<string, unknown>;
		if (typeof x === 'number' && typeof y === 'number' && isFinite(x) && isFinite(y))
			out[id] = { x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) };
	}
	return out;
}

/** Duplicated reminders' ids as stored or sent; anything but a string is left out. */
export function parseReminderCopyIds(raw: unknown): Set<string> {
	return new Set(Array.isArray(raw) ? raw.filter((id) => typeof id === 'string') : []);
}

const COPIES_KEY = (gameId: GameId) => `grim-games:reminder-copies:v1:${gameId}`;

/**
 * Reminders made with ⋯ > Duplicate reminder on this device, by reminder id: new tokens
 * beyond the game's, so they never use up the bank's copies (Trevor, 2026-10-18).
 */
export const reminderCopyIds = {
	read(gameId: GameId): Set<string> {
		try {
			return parseReminderCopyIds(
				JSON.parse(globalThis.localStorage?.getItem(inPlace(COPIES_KEY(gameId))) ?? '[]')
			);
		} catch {
			return new Set();
		}
	},
	write(gameId: GameId, ids: ReadonlySet<string>): void {
		try {
			if (ids.size === 0) globalThis.localStorage?.removeItem(inPlace(COPIES_KEY(gameId)));
			else globalThis.localStorage?.setItem(inPlace(COPIES_KEY(gameId)), JSON.stringify([...ids]));
		} catch {
			// Storage full or blocked: the marks last until the page is closed.
		}
	}
};

/** Extra bank copies as stored, by reminder key; anything but a whole count above 0 is left out. */
export function parseBankCopies(raw: unknown): Map<string, number> {
	const out = new Map<string, number>();
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
	for (const [key, n] of Object.entries(raw as Record<string, unknown>))
		if (typeof n === 'number' && Number.isInteger(n) && n > 0) out.set(key, n);
	return out;
}

const BANK_COPIES_KEY = (gameId: GameId) => `grim-games:bank-copies:v1:${gameId}`;

/**
 * Copies added to the reminder bank with ⋯ > Duplicate reminder on this device, by reminder
 * key (Trevor, 2026-10-20: a duplicate lands in the bank, not on the board).
 */
export const bankCopies = {
	read(gameId: GameId): Map<string, number> {
		try {
			return parseBankCopies(
				JSON.parse(globalThis.localStorage?.getItem(inPlace(BANK_COPIES_KEY(gameId))) ?? '{}')
			);
		} catch {
			return new Map();
		}
	},
	write(gameId: GameId, counts: ReadonlyMap<string, number>): void {
		try {
			if (counts.size === 0) globalThis.localStorage?.removeItem(inPlace(BANK_COPIES_KEY(gameId)));
			else
				globalThis.localStorage?.setItem(
					inPlace(BANK_COPIES_KEY(gameId)),
					JSON.stringify(Object.fromEntries(counts))
				);
		} catch {
			// Storage full or blocked: the copies last until the page is closed.
		}
	}
};

/**
 * Game end conditions the Storyteller dismissed (`GameEndPrompt`), by key, so reopening the
 * game doesn't ask again about the same one.
 */
export const dismissedGameEnds = {
	read(gameId: GameId): string[] {
		return readList(END_DISMISSED_KEY(gameId));
	},
	write(gameId: GameId, keys: readonly string[]): void {
		writeList(END_DISMISSED_KEY(gameId), keys);
	}
};
