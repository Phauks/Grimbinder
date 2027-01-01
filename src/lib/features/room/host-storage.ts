import type { ShareChoices } from '#lib/core/engine/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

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
 * Where a slow game's own room is kept (plan M198): beside the game, so it follows the account to
 * the Storyteller's other devices (game/sync/game-docs.ts), and a game played tonight in this
 * device's usual room leaves the slow one's players where they are.
 */
const slowRoomKey = (gameId: string) => `grim-games:slow-room:v1:${gameId}`;

/** Kept until the room says more, as this device may be closed when it is taken off. */
export interface StoredTogether {
	/** This device's Storyteller, as the room names them (core/sync/room-storytellers.ts). */
	me?: string;
	/** The game they run; none once it is over, when each keeps it as it is. */
	gameId?: GameId;
}

export interface StoredRoom {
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
	const stored = hostRoom.read();
	return stored?.code === code && stored.key ? { host: stored.key } : {};
}
