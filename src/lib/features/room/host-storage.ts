import type { ShareChoices } from '#lib/core/engine/index.ts';
import { readStored } from '#lib/ui/stored.ts';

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
export const STORAGE_KEY = inAppFrame() ? 'grim-games-room-host:lab' : 'grim-games-room-host';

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
}

/**
 * The room's host key as a hello carries it, on the device that runs room `code`: it plays or
 * shows the game there too, and never waits to be let in (core/sync/room-waiting.ts).
 */
export function ownHostKey(code: string): { host?: string } {
	const stored = readStored<StoredRoom>(STORAGE_KEY);
	return stored?.code === code && stored.key ? { host: stored.key } : {};
}
