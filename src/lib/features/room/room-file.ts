import { sha256Hex } from '#lib/core/codes/hash.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

/**
 * A room's files, named by the SHA-256 of their text: the packs a Storyteller's device puts up
 * (core/sync/room-art.ts, room-sound-packs.ts) and the game's script (own-files.ts).
 */

/**
 * The text of the room's file at `path`, only when its checksum is `hash`: unchanged since the
 * Storyteller offered it. Undefined when it can't be loaded or doesn't match.
 */
export async function loadRoomFile(path: string, hash: string): Promise<string | undefined> {
	try {
		const response = await fetchWithTimeout(path, { timeoutMs: SLOW_FETCH_TIMEOUT_MS });
		if (!response.ok) return undefined;
		const bytes = new Uint8Array(await response.arrayBuffer());
		if ((await sha256Hex(bytes)) !== hash) return undefined;
		return new TextDecoder().decode(bytes);
	} catch {
		return undefined;
	}
}

/** Uploads a file to the room whose host key is `key`; whether the room took it. */
export async function uploadRoomFile(
	path: string,
	key: string,
	bytes: Uint8Array<ArrayBuffer>,
	type = 'application/json'
): Promise<boolean> {
	const response = await fetchWithTimeout(path, {
		method: 'PUT',
		timeoutMs: SLOW_FETCH_TIMEOUT_MS,
		headers: { 'Content-Type': type },
		// The key goes ahead of the file in the body, never in the address or a header.
		body: new Blob([`${key}\n`, bytes])
	}).catch(() => undefined);
	return response?.ok === true;
}
