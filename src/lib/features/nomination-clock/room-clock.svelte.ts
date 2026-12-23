/**
 * The nomination clock a room shows (core/sync/room-clock.ts): the Storyteller's device puts it
 * up, and every other grim in the room loads it by its checksum.
 */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { clockText, readClockFile, type ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { roomClockPath } from '#lib/core/sync/room-clock.ts';
import { loadRoomFile, uploadRoomFile } from '#lib/features/room/room-file.ts';
import { soundPacks } from '#lib/features/sound/sound-packs.svelte.ts';
import { clockSoundPack } from './clock-sounds.ts';

let sent: { code: string; hash: string } | undefined;

/** Puts the board's clock up in the open room; its checksum there, or undefined if it failed. */
export async function uploadClock(
	code: string,
	key: string,
	clock: ClockFile
): Promise<string | undefined> {
	const bytes = new TextEncoder().encode(clockText(clock));
	const hash = await sha256Hex(bytes);
	if (sent?.code === code && sent.hash === hash) return hash;
	if (!(await uploadRoomFile(roomClockPath(code, hash), key, bytes))) return undefined;
	sent = { code, hash };
	return hash;
}

class RoomClock {
	#loaded = $state.raw<{ hash: string; clock: ClockFile }>();
	#fetching: string | undefined;

	/**
	 * The clock room `code` names by `hash`, loaded once: undefined until then, when it can't be
	 * read, and while the Storyteller's board shows the app's own.
	 */
	of(code: string | undefined, hash: string | undefined): ClockFile | undefined {
		if (!code || !hash) return undefined;
		if (this.#loaded?.hash === hash) return this.#loaded.clock;
		if (this.#fetching !== hash) {
			this.#fetching = hash;
			void load(code, hash).then((clock) => {
				if (clock) {
					this.#loaded = { hash, clock };
					soundPacks.clock = clockSoundPack(clock);
				} else if (this.#fetching === hash) this.#fetching = undefined;
			});
		}
		return undefined;
	}
}

async function load(code: string, hash: string): Promise<ClockFile | undefined> {
	const text = await loadRoomFile(roomClockPath(code, hash), hash);
	if (text === undefined) return undefined;
	try {
		const read = readClockFile(JSON.parse(text), text.length);
		return read.ok ? read.clock : undefined;
	} catch {
		return undefined;
	}
}

export const roomClock = new RoomClock();
