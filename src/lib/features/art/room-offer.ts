import { artPackText, type ArtPack } from '#lib/core/art/art-pack.ts';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { MAX_ROOM_ART_BYTES, roomArtPath, type RoomArt } from '#lib/core/sync/room-art.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

/**
 * Offers the character art this Storyteller's device shows to its open room (Trevor,
 * 2026-12-17: art packs "loaded from a storytellers device"): the pack's file goes up once per
 * room, then the room is told its name, and each phone may choose it. No art withdraws the
 * offer. `send` passes the room message on; it is false while the room isn't connected.
 */
let offered: { code: string; art: RoomArt | null } | undefined;
let uploading: Promise<unknown> | undefined;

export async function offerArt(
	code: string,
	key: string,
	pack: ArtPack | undefined,
	send: (art: RoomArt | null) => boolean
): Promise<void> {
	await uploading;
	if (!pack) {
		if (offered?.code === code && offered.art === null) return;
		if (send(null)) offered = { code, art: null };
		return;
	}
	const bytes = new TextEncoder().encode(artPackText(pack));
	if (bytes.length > MAX_ROOM_ART_BYTES) return;
	const art = { hash: await sha256Hex(bytes), name: pack.name };
	if (offered?.code === code && JSON.stringify(offered.art) === JSON.stringify(art)) return;
	const upload = fetchWithTimeout(roomArtPath(code, art.hash), {
		method: 'PUT',
		timeoutMs: SLOW_FETCH_TIMEOUT_MS,
		headers: { 'Content-Type': 'application/json' },
		// The key goes ahead of the file in the body, never in the address or a header.
		body: new Blob([`${key}\n`, bytes])
	});
	uploading = upload.catch(() => undefined);
	const response = await upload.catch(() => undefined);
	// Not offered until the next try (another pack, or the room again).
	if (!response?.ok) return;
	if (send(art)) offered = { code, art };
}
