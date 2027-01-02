import type { ShareChoices } from '#lib/core/engine/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { leftUnfinished, withPutBy, type RoomGame, type RoomUse } from './unfinished-room.ts';

/**
 * The window name of the app inside a frame on another of its pages: the Character Analyzer's
 * game and the Features page's demo (AppFrame). Its games stay on this device and never open a
 * room, so nobody can join one from there and a real game's phones never move (Trevor,
 * 2026-12-17: "the features room should not open a durable object that ppl can join", "same
 * with character analyzer").
 */
export const LAB_FRAME_NAME = 'grimbinder-lab';

/**
 * The same frame on the Features page, where the app also plays a made-up account with friends,
 * messages and a call (features/showcase/samples): nothing in it reaches the server or the
 * account signed in here.
 */
export const SAMPLE_FRAME_NAME = 'grimbinder-features';

const frameName = (): unknown => (globalThis as { name?: unknown }).name;

/** Whether this app is in the Features page's frame, with its made-up account. */
export function inSampleFrame(): boolean {
	return frameName() === SAMPLE_FRAME_NAME;
}

/** Whether this app is in such a frame, where no room is ever opened. */
export function inAppFrame(): boolean {
	return frameName() === LAB_FRAME_NAME || inSampleFrame();
}

/**
 * What the Storyteller's device keeps of its room (host.svelte.ts): the code and host key,
 * so the room outlives the page and the game, and Grim view's choices and roles' state. A
 * frame's is its own, and stays empty.
 */
const STORAGE_KEY = inAppFrame() ? 'grim-games-room-host:lab' : 'grim-games-room-host';

/**
 * Where a game's own room is kept: a slow one's (plan M198) from its start, and that of one left
 * half way once another is played (M259). Beside the game, so it follows the account to the
 * Storyteller's other devices (game/sync/game-docs.ts), and a game played tonight in this
 * device's usual room leaves that one's players where they are.
 */
const slowRoomKey = (gameId: string) => `grim-games:slow-room:v1:${gameId}`;

/** Kept until the room says more, as this device may be closed when it is taken off. */
export interface StoredTogether {
	/** This device's Storyteller, as the room names them (core/sync/room-storytellers.ts). */
	me?: string;
	/** The game they run; none once it is over, when each keeps it as it is. */
	gameId?: GameId;
}

/** The rooms of games only the room server has: an open table, or a game with no Storyteller. */
const PUT_BY_KEY = `${STORAGE_KEY}:put-by`;

export interface StoredRoom extends RoomUse {
	code: string;
	key: string;
	/** What of the game goes to the phones with Grim view (Trevor, 2026-11-16). */
	grimChoices?: ShareChoices;
	/** The game whose players may see their own characters now (Trevor, 2026-10-26). */
	rolesShown?: string;
	/** The last game whose players were shown their characters, their minute over or not. */
	rolesShownFor?: string;
	/** When rolesShown turns itself off, in Date.now() ms (roles-shown.svelte.ts). */
	rolesShownUntil?: number;
	/** Others run the room too (storytellers/host-storytellers.svelte.ts). */
	together?: StoredTogether;
}

type RoomPutBy = StoredRoom & { putBy: number };
const putBy = () => readStored<RoomPutBy[]>(PUT_BY_KEY) ?? [];

/** Keeps `room` for the game that goes on in it, which may be opened again. */
function keep(room: StoredRoom): void {
	if (room.playing?.kind === 'game' && room.playing.id)
		return void writeStored(slowRoomKey(room.playing.id), room);
	writeStored(PUT_BY_KEY, withPutBy(putBy(), { ...room, putBy: Date.now() }));
}

/** The slow game whose own room this device is in now; none in its usual room. */
let slowGame: string | undefined;
const keptAt = (game: string | undefined) => (game === undefined ? STORAGE_KEY : slowRoomKey(game));

/** The room this device runs now: its usual one, or a slow game's own while that game is open. */
export const hostRoom = {
	get slowGame(): string | undefined {
		return slowGame;
	},
	read: () => readStored<StoredRoom>(keptAt(slowGame)),
	/** Keeps the room, of the game whose screens are open unless `of` says which. */
	write: (room: StoredRoom | undefined, of = slowGame) => writeStored(keptAt(of), room),
	/** From now on, the slow game's own room, or the usual one. */
	use(gameId: string | undefined): void {
		slowGame = gameId;
	},
	/** The usual room becomes this new slow game's own, with everyone in it. */
	giveTo(gameId: string): void {
		const room = slowGame === undefined && readStored<StoredRoom>(STORAGE_KEY);
		if (!room) return;
		writeStored(slowRoomKey(gameId), room);
		writeStored(STORAGE_KEY, undefined);
		slowGame = gameId;
	},
	/** The slow game is dropped before it began: its room is the usual one again, unless there is one. */
	takeBack(gameId: string): void {
		const room = readStored<StoredRoom>(slowRoomKey(gameId));
		if (!room || readStored<StoredRoom>(STORAGE_KEY)) return;
		writeStored(STORAGE_KEY, room);
		writeStored(slowRoomKey(gameId), undefined);
		if (slowGame === gameId) slowGame = undefined;
	},
	/**
	 * Something else is started: the usual room stays with the game its people left half way, unless
	 * it is `next`, and there is no usual one. Whether it did.
	 */
	leaveUnfinished(next?: RoomGame): boolean {
		const room = readStored<StoredRoom>(STORAGE_KEY);
		if (!room || !leftUnfinished(room, Date.now(), next)) return false;
		keep(room);
		writeStored(STORAGE_KEY, undefined);
		return true;
	},
	/**
	 * A game left half way is opened again: its room is the usual one, and the one that was is kept
	 * for when it is wanted. Whether there was such a room, by its game's id or its code.
	 */
	bringBack({ gameId, code }: { gameId?: string; code?: string }): boolean {
		const room = gameId
			? readStored<StoredRoom>(slowRoomKey(gameId))
			: putBy().find((r) => r.code === code);
		if (!room) return false;
		const usual = readStored<StoredRoom>(STORAGE_KEY);
		if (usual && usual.code !== room.code) keep(usual);
		if (gameId) writeStored(slowRoomKey(gameId), undefined);
		else
			writeStored(
				PUT_BY_KEY,
				putBy().filter((r) => r.code !== code)
			);
		writeStored(STORAGE_KEY, { ...room, putBy: undefined });
		return true;
	},
	/** The key this device runs room `code` with, whether it is in that room now or put it by. */
	keyOf(code: string): string | undefined {
		return [this.read(), ...putBy()].find((room) => room?.code === code)?.key;
	},
	/** Forgets a slow game's own room, and says which it was. */
	forgetSlow(gameId: string): StoredRoom | undefined {
		const room = readStored<StoredRoom>(slowRoomKey(gameId));
		if (room) writeStored(slowRoomKey(gameId), undefined);
		return room;
	}
};

/**
 * The room's host key as a hello carries it, on the device that runs room `code`: it plays or
 * shows the game there too, and never waits to be let in (core/sync/room-waiting.ts).
 */
export function ownHostKey(code: string): { host?: string } {
	const host = hostRoom.keyOf(code);
	return host ? { host } : {};
}
