/**
 * A room's plain HTTP answers, apart from its socket (worker/room.ts): the room's pictures, its
 * character art pack and what the join screen sees before joining.
 */
import { parseRoomArtPath } from '../src/lib/core/sync/room-art.ts';
import { parseRoomImagePath } from '../src/lib/core/sync/room-images.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { roomArt } from './room-art-store.ts';
import { roomImage } from './room-image-store.ts';
import { previewResponse } from './room-preview.ts';

/** The answer to a request that isn't a socket upgrade, or undefined for an upgrade. */
export function roomHttp(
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
	if (request.headers.get('Upgrade') !== 'websocket')
		return previewResponse(storage, request, room);
	return undefined;
}
