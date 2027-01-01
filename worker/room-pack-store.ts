/**
 * The packs a Storyteller's device puts in its room: the character art it offers
 * (core/sync/room-art.ts), the sound packs its moments play (core/sync/room-sound-packs.ts) and
 * the nomination clock and layered background its board shows (core/sync/room-clock.ts,
 * core/sync/room-background.ts).
 */
import { runsRoom } from '../src/lib/core/sync/room-storytellers.ts';
import { readArtPack } from '../src/lib/core/art/art-pack.ts';
import { sha256Hex as sha256 } from '../src/lib/core/codes/hash.ts';
import { readClockFile } from '../src/lib/core/nomination-clock/clock-file.ts';
import { readSoundPack } from '../src/lib/core/sound/sound-pack.ts';
import { pictureBytes } from '../src/lib/core/workshop/workshop-pictures.ts';
import {
	PICTURE_HELD_STATUS,
	type PictureAnswer,
	type PictureState
} from '../src/lib/core/protocol/pictures/picture-check.ts';
import { readCappedBytes } from '../src/lib/core/sync/request-body.ts';
import { MAX_ROOM_ART_BYTES, setRoomArt } from '../src/lib/core/sync/room-art.ts';
import {
	MAX_ROOM_BACKGROUND_BYTES,
	readRoomBackground
} from '../src/lib/core/sync/room-background.ts';
import { MAX_ROOM_CLOCK_BYTES } from '../src/lib/core/sync/room-clock.ts';
import { splitUpload } from '../src/lib/core/sync/room-images.ts';
import { setRoomNeeds } from '../src/lib/core/sync/room-needs.ts';
import type { ClientMessage } from '../src/lib/core/sync/room-protocol.ts';
import {
	MAX_ROOM_SOUND_PACK_BYTES,
	setRoomSoundPacks
} from '../src/lib/core/sync/room-sound-packs.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import type { VoiceState } from '../src/lib/core/sync/room-voice.ts';

interface StoredPack {
	hash: string;
	/** The file, or its first part when `parts` says there are more. */
	bytes: ArrayBuffer;
	/** How many more parts there are, each kept beside this one (`partKey`). */
	parts?: number;
}

/** One stored value stays under Cloudflare's 2 MB, so a larger pack is kept in parts. */
const PART_BYTES = 1_900_000;
const partKey = (key: string, part: number) => `${key}:${part}`;

async function readPack(
	storage: DurableObjectStorage,
	key: string,
	hash: string
): Promise<Blob | undefined> {
	const pack = await storage.get<StoredPack>(key);
	if (pack?.hash !== hash) return undefined;
	const parts = [pack.bytes];
	for (let part = 1; part <= (pack.parts ?? 0); part++) {
		const bytes = await storage.get<ArrayBuffer>(partKey(key, part));
		if (!bytes) return undefined;
		parts.push(bytes);
	}
	return new Blob(parts);
}

async function writePack(
	storage: DurableObjectStorage,
	key: string,
	hash: string,
	file: Uint8Array
): Promise<void> {
	const part = (n: number) => file.slice(n * PART_BYTES, (n + 1) * PART_BYTES).buffer;
	const parts = Math.ceil(file.length / PART_BYTES) - 1;
	for (let n = 1; n <= parts; n++) await storage.put(partKey(key, n), part(n));
	// Last, so a pack is there only with all its parts.
	await storage.put(key, {
		hash,
		bytes: part(0),
		...(parts > 0 ? { parts } : {})
	} satisfies StoredPack);
}

/** Where a kind of pack is kept, and what the app's own reader takes. */
interface PackKind {
	key: string;
	max: number;
	reads: (json: unknown, size: number) => boolean;
	/** Refuses a pack whose pictures others may not see. */
	refuse?: (json: unknown) => Promise<Response | undefined>;
	/** Makes room for a new pack, before it is stored. */
	tidy?: () => Promise<void>;
}

/**
 * One pack: the Storyteller's device uploads it (PUT, its room key ahead of the file) and the
 * room's devices load it (GET). Named by the hash of its text, so a stored pack never changes
 * and can be cached for as long as the room lasts.
 */
async function roomPack(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	hash: string,
	touch: () => Promise<void>,
	{ key, max, reads, refuse, tidy }: PackKind
): Promise<Response> {
	if (!room) return new Response('No such room', { status: 404 });
	if (request.method === 'GET') {
		const pack = await readPack(storage, key, hash);
		if (!pack) return new Response('No such pack', { status: 404 });
		return new Response(pack, {
			headers: {
				'Content-Type': 'application/json',
				'Cache-Control': 'private, max-age=86400, immutable',
				'X-Content-Type-Options': 'nosniff'
			}
		});
	}
	if (request.method !== 'PUT') return new Response('Method not allowed', { status: 405 });
	const body = await readCappedBytes(request, max + 130);
	if (!body) return new Response('Too large', { status: 413 });
	const upload = splitUpload(body);
	if (!upload) return new Response('Bad request', { status: 400 });
	if (!runsRoom(room, await sha256(upload.key)))
		return new Response('Not the Storyteller', { status: 403 });
	if (upload.image.length > max) return new Response('Too large', { status: 413 });
	if ((await sha256(upload.image)) !== hash) return new Response('Wrong hash', { status: 400 });
	// Only a pack the app's own reader takes is kept: phones are offered nothing else.
	if (!isPack(upload.image, reads)) return new Response('Not a pack', { status: 422 });
	const refused = await refuse?.(JSON.parse(new TextDecoder().decode(upload.image)));
	if (refused) return refused;
	await tidy?.();
	await writePack(storage, key, hash, upload.image);
	await touch();
	return new Response(null, { status: 204 });
}

function isPack(bytes: Uint8Array, reads: PackKind['reads']): boolean {
	try {
		const text = new TextDecoder().decode(bytes);
		return reads(JSON.parse(text), text.length);
	} catch {
		return false;
	}
}

/** The room's character art pack. The room keeps one; uploading another replaces it. */
export function roomArt(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	hash: string,
	touch: () => Promise<void>
): Promise<Response> {
	return roomPack(storage, request, room, hash, touch, {
		key: 'art',
		max: MAX_ROOM_ART_BYTES,
		reads: (json, size) => readArtPack(json, size).ok
	});
}

/** The nomination clock on the board. The room keeps one; uploading another replaces it. */
export function roomClock(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	hash: string,
	touch: () => Promise<void>
): Promise<Response> {
	return roomPack(storage, request, room, hash, touch, {
		key: 'clock',
		max: MAX_ROOM_CLOCK_BYTES,
		reads: (json, size) => readClockFile(json, size).ok
	});
}

/** The layered background on the board. The room keeps one; uploading another replaces it. */
export function roomBackground(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	hash: string,
	touch: () => Promise<void>,
	/** Whether others may see a picture (worker/pictures/). */
	checked: (bytes: ArrayBuffer, hash: string) => Promise<PictureState>
): Promise<Response> {
	return roomPack(storage, request, room, hash, touch, layersKind('background', checked));
}

const PLACES = 'place:';

/** The background of one of the room's places, kept while a place names it (`VoiceRoom.look`). */
export function roomPlaceLook(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	hash: string,
	touch: () => Promise<void>,
	checked: (bytes: ArrayBuffer, hash: string) => Promise<PictureState>
): Promise<Response> {
	return roomPack(storage, request, room, hash, touch, {
		...layersKind(PLACES + hash, checked),
		// Uploaded and never named, or no longer: gone, as with the sound packs.
		tidy: async () => {
			const voice = await storage.get<VoiceState>('voice');
			await dropOthers(
				storage,
				PLACES,
				(voice?.rooms ?? []).flatMap((place) => place.look ?? [])
			);
		}
	});
}

/** A layered background's file, refused while others may not see one of its pictures. */
const layersKind = (
	key: string,
	checked: (bytes: ArrayBuffer, hash: string) => Promise<PictureState>
): PackKind => ({
	key,
	max: MAX_ROOM_BACKGROUND_BYTES,
	reads: (json) => readRoomBackground(json) !== undefined,
	refuse: async (json) => {
		for (const { picture } of readRoomBackground(json) ?? []) {
			if (!picture) continue;
			const read = pictureBytes(picture);
			// One that can't be read is held, as it could be anything.
			const state = read ? await checked(read.bytes.buffer, await sha256(read.bytes)) : 'held';
			if (state !== 'fine')
				return Response.json({ state } satisfies PictureAnswer, { status: PICTURE_HELD_STATUS });
		}
		return undefined;
	}
});

const SOUNDS = 'sounds:';

/** One of the room's sound packs, kept while the room names it (`offeredMessage`). */
export function roomSoundPack(
	storage: DurableObjectStorage,
	request: Request,
	room: RoomState | undefined,
	hash: string,
	touch: () => Promise<void>
): Promise<Response> {
	return roomPack(storage, request, room, hash, touch, {
		key: SOUNDS + hash,
		max: MAX_ROOM_SOUND_PACK_BYTES,
		reads: (json, size) => readSoundPack(json, size).ok,
		// Uploaded and never named: gone, so a room holds one more than it names at most.
		tidy: () => dropUnnamed(storage, room)
	});
}

const dropUnnamed = (storage: DurableObjectStorage, room: RoomState | undefined) =>
	dropOthers(
		storage,
		SOUNDS,
		(room?.soundPacks ?? []).map((pack) => pack.hash)
	);

/** Deletes every pack kept under `prefix` but the ones the room names. */
async function dropOthers(
	storage: DurableObjectStorage,
	prefix: string,
	hashes: readonly string[]
): Promise<void> {
	const named = hashes.map((hash) => prefix + hash);
	const kept = await storage.list({ prefix });
	// A pack's parts are named after it.
	const gone = [...kept.keys()].filter((key) => !named.some((name) => key.startsWith(name)));
	if (gone.length) await storage.delete(gone);
}

/** The Storyteller's device says what it offers the room: its art, sound packs or Workshop items. */
export async function offeredMessage(
	storage: DurableObjectStorage,
	room: RoomState,
	message: Extract<ClientMessage, { type: 'art' | 'sound-packs' | 'needs' }>
): Promise<RoomState> {
	if (message.type === 'art') return setRoomArt(room, message.art);
	if (message.type === 'needs') return setRoomNeeds(room, message.needs);
	const next = setRoomSoundPacks(room, message.packs);
	if (next !== room) await dropUnnamed(storage, next);
	return next;
}
