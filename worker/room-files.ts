import { parseRoomArtPath } from '../src/lib/core/sync/room-art.ts';
import { parseRoomImagePath } from '../src/lib/core/sync/room-images.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { roomArt } from './room-art-store.ts';
import { roomImage } from './room-image-store.ts';

/**
 * A room's stored files by their path: its pictures and its character art. None for any other
 * path, which the room answers itself.
 */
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
