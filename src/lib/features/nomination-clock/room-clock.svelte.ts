/**
 * The nomination clock a room shows (core/sync/room-clock.ts): the Storyteller's device puts it
 * up, and every other grim in the room loads it by its checksum.
 */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { clockText, readClockFile, type ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { roomClockPath } from '#lib/core/sync/room-clock.ts';
import { LoadedRoomFile } from '#lib/features/room/loaded-room-file.svelte.ts';
import { uploadRoomFile } from '#lib/features/room/room-file.ts';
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

/** The clock on the Storyteller's board; none while it shows the app's own. */
export const roomClock = new LoadedRoomFile<ClockFile>(
	roomClockPath,
	(json, size) => {
		const read = readClockFile(json, size);
		return read.ok ? read.clock : undefined;
	},
	(clock) => (soundPacks.clock = clockSoundPack(clock))
);
