/**
 * What a room and the program on the Storyteller's own computer say to each other (plan M197).
 * The program carries the call's voices and pictures in place of our call service; the room, the
 * game, chat and votes stay here, and the program is told nothing of them but what its window
 * shows the Storyteller: the game's name and who is in the call. It dials out to
 * `/api/room/<code>/call-host`, so nothing on a home network has to accept a connection from us.
 *
 * Connecting moves nothing: the call goes there when the Storyteller saves that choice in Change
 * call (`voice-program`), which shows them first whether this computer's upload is enough.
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

/** Who is in the call, for the program's window: their names by their sessions' ids. */
export interface CallHostPeople {
	type: 'people';
	game?: string;
	people: Record<string, string>;
}

export const PROGRAM_SYSTEMS = ['windows', 'mac', 'linux'] as const;
export type ProgramSystem = (typeof PROGRAM_SYSTEMS)[number];

/** Where the program's installer for `system` downloads from. */
export const programPath = (system: ProgramSystem): string => `/api/call-host/program/${system}`;

/** The room wants the upload tested again; the program answers with its own `speed`. */
export interface CallHostTest {
	type: 'speed';
}

/**
 * What the program says: that it is still there, every `BEAT_MS`, the answer to an ask, or how
 * much its computer can send, in Mbps (0: the test failed).
 */
export type CallHostSays =
	| { type: 'beat' }
	| { type: 'speed'; up: number }
	| { type: 'answer'; id: number; status: number; body: unknown };

/** What the Storyteller's own device hears of the program, for Change call. */
export interface CallProgram {
	/** It is open and connected to this room. */
	open: boolean;
	/** The call runs on it, or goes back to it once it is there. */
	on: boolean;
	/** What its computer can send, in Mbps: 0 when the test failed, left out until it has run. */
	up?: number;
}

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
