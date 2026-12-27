/**
 * What a room and the program on someone's own computer say to each other (plan M197).
 * The program carries the call's voices and pictures in place of our call service; the room, the
 * game, chat and votes stay here, and the program is told nothing of them but what its window
 * shows its person: the game's name and who is in the call. It dials out to
 * `/api/room/<code>/call-host`, so nothing on a home network has to accept a connection from us.
 *
 * Connecting moves nothing: it offers the computer to the room (call-computers.ts), and the call
 * goes there once the Storyteller picks it and its person agrees.
 */

/** The program's version, as its installers have it (programs/call-host/app/tauri.conf.json). */
export const PROGRAM_VERSION = '0.1.0';

/** Goes up when a program of the older format can no longer carry a call. */
export const CALL_HOST_FORMAT = 1;
/** The header the program says its format in, as it connects. */
export const CALL_HOST_FORMAT_HEADER = 'Call-Host-Format';

/** The room asks for what it would ask our call service: the same paths and bodies. */
export interface CallHostAsk {
	type: 'ask';
	id: number;
	method: string;
	path: string;
	body: unknown;
}

/**
 * Who is in the call, for the program's window: their names by their sessions' ids. A player's
 * computer gets none, as it could then tell who is in a private talk with whom.
 */
export interface CallHostPeople {
	type: 'people';
	game?: string;
	people: Record<string, string>;
}

export const PROGRAM_SYSTEMS = ['windows', 'mac', 'linux'] as const;
export type ProgramSystem = (typeof PROGRAM_SYSTEMS)[number];

/** Where the program's installer for `system` downloads from. */
export const programPath = (system: ProgramSystem): string => `/api/call-host/program/${system}`;

/** The call went elsewhere, and the computer is still offered. Older programs pass over it. */
export interface CallHostIdle {
	type: 'idle';
}

/**
 * What the program says: that it is still there, every `BEAT_MS`, the answer to an ask, how much
 * its computer can send, in Mbps (0: the test failed), or how many people in the call are `near`:
 * on its own network or that computer itself, so they take none of its internet. Only the
 * number, never who.
 */
export type CallHostSays =
	| { type: 'beat' }
	| { type: 'speed'; up: number }
	| { type: 'near'; count: number }
	| { type: 'answer'; id: number; status: number; body: unknown };

export const BEAT_MS = 2000;
/** This long without a word and the program is gone: its computer sleeps or lost its internet. */
export const SILENT_MS = 3 * BEAT_MS;
/** A program back after a drop carries the call again once it has stayed this long. */
export const STEADY_MS = 10_000;
/** An ask not answered in this long has failed, as one to our call service would. */
export const ANSWER_MS = 8000;
/** The largest answer the program gives holds one device's whole call description. */
export const MAX_SAYS = 256 * 1024;

/** Whether `servers` have a relay of ours, which hides a device's address from that computer. */
export const hasRelay = (servers: readonly { urls: string | string[] }[]): boolean =>
	servers.some(({ urls }) => [urls].flat().some((url) => /^turns?:/.test(url)));

/** A message from the program, checked; `null` when it isn't one. */
export function parseCallHostSays(raw: string): CallHostSays | null {
	if (raw.length > MAX_SAYS) return null;
	let said: Record<string, unknown> | null;
	try {
		said = JSON.parse(raw) as Record<string, unknown> | null;
	} catch {
		return null;
	}
	if (typeof said !== 'object' || said === null) return null;
	if (said.type === 'beat') return { type: 'beat' };
	if (said.type === 'speed') {
		const up = said.up;
		return typeof up === 'number' && up >= 0 && up < 1e6 ? { type: 'speed', up } : null;
	}
	if (said.type === 'near') {
		const count = said.count as number;
		return Number.isInteger(count) && count >= 0 && count < 1000 ? { type: 'near', count } : null;
	}
	if (said.type !== 'answer' || !Number.isInteger(said.id)) return null;
	const { status } = said;
	// Anything a web answer with a body can't have counts as the program failing.
	const usable = Number.isInteger(status) && (status as number) >= 200 && (status as number) <= 599;
	const bodiless = [204, 205, 304].includes(status as number);
	return {
		type: 'answer',
		id: said.id as number,
		status: usable && !bodiless ? (status as number) : 502,
		body: said.body ?? {}
	};
}
