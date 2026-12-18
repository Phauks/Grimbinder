/**
 * The files a room keeps beside its state, served from the room's own paths: its pictures
 * (core/sync/room-images.ts) and the Storyteller's art pack (core/sync/room-art.ts).
 */
import { parseRoomArtPath } from '../src/lib/core/sync/room-art.ts';
import { parseRoomImagePath } from '../src/lib/core/sync/room-images.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { roomArt } from './room-art-store.ts';
import { roomImage } from './room-image-store.ts';

/** The answer for a request to one of the room's files; undefined for any other path. */
export function roomFile(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	touch: () => Promise<void>
): Promise<Response> | undefined {
	const { pathname } = new URL(request.url);
	const image = parseRoomImagePath(pathname);
	if (image) return roomImage(storage, request, room, image.hash, touch);
	const art = parseRoomArtPath(pathname);
	if (art) return roomArt(storage, request, room, art.hash, touch);
	return undefined;
}
