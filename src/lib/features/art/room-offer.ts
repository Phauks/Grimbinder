import { artPackText, type ArtPack } from '#lib/core/art/art-pack.ts';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import {
	MAX_ROOM_ART_BYTES,
	ownArtFacts,
	roomArtPath,
	type FileSource,
	type RoomArt
} from '#lib/core/sync/room-art.ts';
import { uploadRoomFile } from '#lib/features/room/room-file.ts';

/**
 * Offers the character art this Storyteller's device shows to its open room (Trevor,
 * 2026-12-17: art packs "loaded from a storytellers device"): the pack's file goes up once per
 * room, then the room is told its name, and each phone may choose it. No art withdraws the
 * offer. A pack not everyone can get on the Workshop goes with the facts a player sees before
 * trusting it (Trevor, 2026-12-18). `send` passes the room message on; it is false while
 * the room isn't connected.
 */
let offered: { code: string; art: RoomArt | null } | undefined;
let uploading: Promise<unknown> | undefined;

export async function offerArt(
	code: string,
	key: string,
	pack: ArtPack | undefined,
	source: FileSource,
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
	const art: RoomArt = { hash: await sha256Hex(bytes), name: pack.name };
	if (source !== 'workshop') {
		art.own = ownArtFacts(pack, bytes.length);
		if (source === 'bought') art.own.paid = true;
	}
	if (offered?.code === code && JSON.stringify(offered.art) === JSON.stringify(art)) return;
	const upload = uploadRoomFile(roomArtPath(code, art.hash), key, bytes);
	uploading = upload;
	// Not offered until the next try (another pack, or the room again).
	if (!(await upload)) return;
	if (send(art)) offered = { code, art };
}
