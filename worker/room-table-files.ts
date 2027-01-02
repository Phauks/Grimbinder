/** What a device sends a room's table over HTTP, and who may (`RoomTable`). */
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { readCappedBytes } from '../src/lib/core/sync/request-body.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { splitUpload } from '../src/lib/core/sync/room-images.ts';
import { runsRoom } from '../src/lib/core/sync/room-storytellers.ts';

export function parsed(file: Uint8Array): unknown {
	try {
		return JSON.parse(new TextDecoder().decode(file));
	} catch {
		return undefined;
	}
}

const refuse = (status: number, why: string) => new Response(why, { status });

/** Whose body is their host key alone; what to answer, when they don't run the room. */
export async function refusedAsHost(
	request: Request,
	room: RoomState
): Promise<Response | undefined> {
	const key = await readCappedBytes(request, 128);
	return key && runsRoom(room, await sha256Hex(key))
		? undefined
		: refuse(403, 'Not the device that runs the room');
}

/** The file the device that runs the room sent after its host key, or what to answer instead. */
export async function hostUpload(
	request: Request,
	room: RoomState,
	most: number
): Promise<Uint8Array | Response> {
	const body = await readCappedBytes(request, most + 130);
	if (!body) return refuse(413, 'Too large');
	const upload = splitUpload(body);
	if (!upload) return refuse(400, 'Bad request');
	if (!runsRoom(room, await sha256Hex(upload.key)))
		return refuse(403, 'Not the device that runs the room');
	return upload.image.length > most ? refuse(413, 'Too large') : upload.image;
}
