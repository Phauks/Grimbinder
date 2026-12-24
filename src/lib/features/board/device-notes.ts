/**
 * Small things the grimoire keeps on this device, outside the game's event log:
 * - where seats are drawn on this screen (oval or circle, gaps, seats placed by hand). The
 *   seating order is game state; how it is laid out on one device is not.
 *
 * All live in localStorage with a version in the key, and anything unreadable is ignored.
 */
import { inPlace } from '#lib/ui/storage-slot.ts';
import { isAlignmentId, type Alignment } from '#lib/core/data/types.ts';
import type { GameId, SeatId } from '#lib/core/model/index.ts';
import { savedGameChanges } from '#lib/features/game/saved-game-changes.ts';
import { parseEndReason, type EndReason } from '#lib/core/rules/game-end/end-reason.ts';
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
	seatsFor,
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
			seats: seatsFor(map, seats),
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
			this.save({ ...room, map, seats: seatsFor(map, room.seats) });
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

const START_KEY = (gameId: GameId) => `grim-games:game-start:v1:${gameId}`;

/**
 * When the game's first night began on this device (Trevor, 2026-10-23), for the game's
 * length on the board; with `endedGames` it gives the final length. Set once, by Start game.
 */
export const gameStarts = {
	read(gameId: GameId): number | undefined {
		try {
			const at = Number(globalThis.localStorage?.getItem(inPlace(START_KEY(gameId))) ?? NaN);
			return Number.isFinite(at) && at > 0 ? at : undefined;
		} catch {
			return undefined;
		}
	},
	/** Records now as the start, unless the game already has one. */
	start(gameId: GameId, now = Date.now()): void {
		if (gameStarts.read(gameId) !== undefined) return;
		try {
			globalThis.localStorage?.setItem(inPlace(START_KEY(gameId)), String(now));
		} catch {
			// Storage blocked: the length shows only while this page stays open.
		}
	}
};

const NIGHT_STARTS_KEY = (gameId: GameId) => `grim-games:night-starts:v1:${gameId}`;

const isTime = (at: unknown): at is number =>
	typeof at === 'number' && Number.isFinite(at) && at > 0;

function parseNightStarts(raw: object): Record<number, number> {
	return Object.fromEntries(
		Object.entries(raw).filter(([night, at]) => Number(night) > 1 && isTime(at))
	);
}

/**
 * When each night after the first began on this device, by its number (Night 2 on), for
 * History's stages (Trevor, 2026-11-19); Night 1 begins at `gameStarts`. Set once per night.
 */
export const nightStarts = {
	read(gameId: GameId): Record<number, number> {
		try {
			const raw: unknown = JSON.parse(
				globalThis.localStorage?.getItem(inPlace(NIGHT_STARTS_KEY(gameId))) ?? '{}'
			);
			return raw && typeof raw === 'object' ? parseNightStarts(raw) : {};
		} catch {
			return {};
		}
	},
	/** Records now as night `night`'s start, unless it has one. */
	start(gameId: GameId, night: number, now = Date.now()): void {
		const starts = nightStarts.read(gameId);
		if (night < 2 || starts[night] !== undefined) return;
		try {
			globalThis.localStorage?.setItem(
				inPlace(NIGHT_STARTS_KEY(gameId)),
				JSON.stringify({ ...starts, [night]: now })
			);
		} catch {
			// Storage blocked: History shows that night within its day.
		}
	}
};

/** When this device saw the game start (Night 1) and each later night begin, by number. */
export interface StageStarts {
	game?: number;
	nights: Record<number, number>;
}

/** Both of a game's stage times, as they go with its grimoire to another device. */
export const stageStarts = {
	read(gameId: GameId): StageStarts {
		const game = gameStarts.read(gameId);
		return { ...(game === undefined ? {} : { game }), nights: nightStarts.read(gameId) };
	},
	/** Keeps the times a grimoire brought; one this device already has stays. */
	keep(gameId: GameId, starts: StageStarts): void {
		if (starts.game !== undefined) gameStarts.start(gameId, starts.game);
		for (const [night, at] of Object.entries(starts.nights))
			nightStarts.start(gameId, Number(night), at);
	}
};

/** Stage times as sent with a grimoire; anything that isn't one is left out. */
export function parseStageStarts(raw: unknown): StageStarts {
	const { game, nights } = (raw ?? {}) as { game?: unknown; nights?: unknown };
	return {
		...(isTime(game) ? { game } : {}),
		nights: nights && typeof nights === 'object' ? parseNightStarts(nights) : {}
	};
}

const NIGHT_KEY = (gameId: GameId) => `grim-games:night:v1:${gameId}`;

/**
 * Where the Storyteller is in the night on this device, so a reload or an app update opens
 * it again (Trevor, 2026-10-16): the steps ticked off, and which night order view was open.
 */
export interface NightView {
	/** Ticked steps (`<day>:<night>:<step id>`). */
	done: string[];
	/** The night being run, by the number of days before it (it ends when Dawn is ticked). */
	day?: number;
	/** The night order sheet was open. */
	sheet?: boolean;
	/** The walk-through under the board: which night and which step. */
	walk?: { night: 'first' | 'other'; index: number };
	/** The step dialog: which night and which step. */
	guided?: { night: 'first' | 'other'; stepId: string };
}

/**
 * Tonight's night has begun on this device: a step of it is ticked and no new day has started
 * since. The board and the saved games list both read it (gamePhase). For an ended game Dusk
 * alone does not count: a game that ends at an Execution ends on that day (Trevor,
 * 2026-10-24), though the Execution ticked Dusk before End game was asked.
 */
export function nightUnderway(
	view: { done: readonly string[]; day?: number },
	days: number,
	ended = false
): boolean {
	return (
		(view.day ?? days) === days &&
		view.done.some((key) => key.startsWith(`${days}:`) && !(ended && key.endsWith(':dusk')))
	);
}

const isNight = (v: unknown): v is 'first' | 'other' => v === 'first' || v === 'other';

function parseNightView(raw: unknown): NightView {
	const view: NightView = { done: [] };
	if (typeof raw !== 'object' || raw === null) return view;
	const r = raw as Record<string, unknown>;
	if (Array.isArray(r.done)) view.done = r.done.filter((v): v is string => typeof v === 'string');
	if (r.sheet === true) view.sheet = true;
	if (Number.isInteger(r.day) && (r.day as number) >= 0) view.day = r.day as number;
	const walk = r.walk as Record<string, unknown> | undefined;
	if (walk && isNight(walk.night) && Number.isInteger(walk.index) && (walk.index as number) >= 0)
		view.walk = { night: walk.night, index: walk.index as number };
	const guided = r.guided as Record<string, unknown> | undefined;
	if (guided && isNight(guided.night) && typeof guided.stepId === 'string')
		view.guided = { night: guided.night, stepId: guided.stepId };
	return view;
}

export const nightViews = {
	read(gameId: GameId): NightView {
		try {
			return parseNightView(
				JSON.parse(globalThis.localStorage?.getItem(inPlace(NIGHT_KEY(gameId))) ?? '{}')
			);
		} catch {
			return { done: [] };
		}
	},
	write(gameId: GameId, view: NightView): void {
		try {
			const empty = view.done.length === 0 && !view.sheet && !view.walk && !view.guided;
			if (empty) globalThis.localStorage?.removeItem(inPlace(NIGHT_KEY(gameId)));
			else globalThis.localStorage?.setItem(inPlace(NIGHT_KEY(gameId)), JSON.stringify(view));
		} catch {
			// Storage full or blocked: the night lasts until the page is closed.
		}
	}
};

const ENDED_KEY = 'grim-games:ended-games:v1';

/**
 * A game the Storyteller ended (Trevor, 2026-10-16), which team won if recorded, and how
 * (Trevor, 2026-10-18; absent for games ended before End game asked).
 */
export interface EndedGame {
	endedAt: number;
	winner?: Alignment;
	reason?: EndReason;
	/**
	 * Players on the other team who won too, the Storyteller's call (the Politician winning with
	 * evil, Trevor, 2026-11-03).
	 */
	alsoWon?: SeatId[];
}

/** An ended game as stored or synced, or undefined when it isn't one. */
export function parseEndedGame(raw: unknown): EndedGame | undefined {
	const e = raw as Record<string, unknown> | null | undefined;
	if (!e || typeof e.endedAt !== 'number') return undefined;
	const ended: EndedGame = { endedAt: e.endedAt };
	if (!isAlignmentId(e.winner)) return ended;
	ended.winner = e.winner;
	const reason = parseEndReason(e.reason);
	if (reason) ended.reason = reason;
	const also = Array.isArray(e.alsoWon)
		? e.alsoWon.filter((x): x is SeatId => typeof x === 'string')
		: [];
	if (also.length > 0) ended.alsoWon = also;
	return ended;
}

function readEnded(): Record<string, EndedGame> {
	try {
		const raw: unknown = JSON.parse(globalThis.localStorage?.getItem(inPlace(ENDED_KEY)) ?? '{}');
		if (typeof raw !== 'object' || raw === null) return {};
		const out: Record<string, EndedGame> = {};
		for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
			const ended = parseEndedGame(v);
			if (ended) out[id] = ended;
		}
		return out;
	} catch {
		return {};
	}
}

function writeEnded(all: Record<string, EndedGame>): void {
	try {
		globalThis.localStorage?.setItem(inPlace(ENDED_KEY), JSON.stringify(all));
	} catch {
		// Storage blocked: the game stays in the active list.
	}
}

/**
 * Ended games: moved out of Continue and Resume into History on this device. The game
 * itself stays saved, so reopening it puts it back.
 */
export const endedGames = {
	read: readEnded,
	end(
		gameId: GameId,
		winner?: Alignment,
		reason?: EndReason,
		alsoWon: readonly SeatId[] = []
	): void {
		writeEnded({
			...readEnded(),
			[gameId]: {
				endedAt: Date.now(),
				...(winner ? { winner } : {}),
				...(winner && reason ? { reason } : {}),
				...(winner && alsoWon.length > 0 ? { alsoWon: [...alsoWon] } : {})
			}
		});
		savedGameChanges.changed(gameId);
	},
	reopen(gameId: GameId): void {
		const all = readEnded();
		if (!(gameId in all)) return;
		delete all[gameId];
		writeEnded(all);
		savedGameChanges.changed(gameId);
	},
	/** Puts the game's ending here as the account has it, or none. */
	set(gameId: GameId, ended: EndedGame | undefined): void {
		const all = readEnded();
		delete all[gameId];
		writeEnded(ended ? { ...all, [gameId]: ended } : all);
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
