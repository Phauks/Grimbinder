/** The character art pack a Storyteller's device offers its room (core/sync/room-art.ts). */
import { readArtPack } from '../src/lib/core/art/art-pack.ts';
import { sha256Hex as sha256 } from '../src/lib/core/codes/hash.ts';
import { MAX_ROOM_ART_BYTES } from '../src/lib/core/sync/room-art.ts';
import { splitUpload } from '../src/lib/core/sync/room-images.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';

interface StoredArt {
	hash: string;
	bytes: ArrayBuffer;
}

/**
 * The room's pack: the Storyteller's device uploads it (PUT, its room key ahead of the file) and
 * phones load it (GET). The room keeps one; uploading another replaces it. Named by the hash of
 * its text, so a stored pack never changes and can be cached for as long as the room lasts.
 */
export async function roomArt(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	hash: string,
	touch: () => Promise<void>
): Promise<Response> {
	if (!room) return new Response('No such room', { status: 404 });
	if (request.method === 'GET') {
		const art = await storage.get<StoredArt>('art');
		if (art?.hash !== hash) return new Response('No such art pack', { status: 404 });
		return new Response(art.bytes, {
			headers: {
				'Content-Type': 'application/json',
				'Cache-Control': 'private, max-age=86400, immutable',
				'X-Content-Type-Options': 'nosniff'
			}
		});
	}
	if (request.method !== 'PUT') return new Response('Method not allowed', { status: 405 });
	const body = new Uint8Array(await request.arrayBuffer());
	if (body.length > MAX_ROOM_ART_BYTES + 130) return new Response('Too large', { status: 413 });
	const upload = splitUpload(body);
	if (!upload) return new Response('Bad request', { status: 400 });
	if ((await sha256(upload.key)) !== room.hostKeyHash)
		return new Response('Not the Storyteller', { status: 403 });
	if (upload.image.length > MAX_ROOM_ART_BYTES) return new Response('Too large', { status: 413 });
	if ((await sha256(upload.image)) !== hash) return new Response('Wrong hash', { status: 400 });
	// Only a pack the app's own reader takes is kept: phones are offered nothing else.
	if (!isArtPack(upload.image)) return new Response('Not an art pack', { status: 422 });
	await storage.put('art', { hash, bytes: upload.image.slice().buffer } satisfies StoredArt);
	await touch();
	return new Response(null, { status: 204 });
}

function isArtPack(bytes: Uint8Array): boolean {
	try {
		const text = new TextDecoder().decode(bytes);
		return readArtPack(JSON.parse(text), text.length).ok;
	} catch {
		return false;
	}
}
