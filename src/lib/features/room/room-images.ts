import type { Layer } from '#lib/core/backgrounds/layers.ts';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import {
	PICTURE_HELD_STATUS,
	readPictureAnswer,
	type PictureState
} from '#lib/core/protocol/pictures/picture-check.ts';
import {
	placeLookPath,
	readRoomBackground,
	roomBackgroundPath
} from '#lib/core/sync/room-background.ts';
import {
	isRoomImageType,
	MAX_ROOM_IMAGE_BYTES,
	roomImagePath
} from '#lib/core/sync/room-images.ts';
import { shrinkImage } from '#lib/features/board/backgrounds.ts';
import { checkPicture } from '#lib/features/pictures/picture-check-api.ts';
import { dataUrlBlob } from '#lib/ui/data-url.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { uploadRoomFile } from './room-file.ts';

/**
 * Uploads a picture to the open room for the whole table (core/sync/room-images.ts), from the
 * Storyteller's device, and says its name there: the hash of its bytes. Each picture goes up
 * once per room; one too large for the room is shrunk further first.
 */
/** The room holds back a picture that didn't pass the check; its `state` says what comes next. */
export class PictureRefused extends Error {
	constructor(
		readonly state: PictureState,
		/** The one in a layered background that didn't pass. */
		readonly picture?: Blob
	) {
		super(`The picture is ${state}`);
	}
}

const ASK_AGAIN_MS = 5 * 60_000;

const uploads = new WeakMap<Blob, Map<string, Promise<string>>>();

export const uploadRoomImage = (code: string, key: string, image: Blob): Promise<string> =>
	oncePerRoom(code, image, () => send(code, key, image));

/** Uploads a layered background's file (core/sync/room-background.ts) the same way. */
export const uploadRoomLayers = (code: string, key: string, file: Blob): Promise<string> =>
	oncePerRoom(code, file, () => sendLayers(roomBackgroundPath, code, key, file));

/** Uploads the background of one of the room's places (core/sync/room-voice.ts), by itself. */
export const uploadPlaceLook = (code: string, key: string, file: Blob): Promise<string> =>
	sendLayers(placeLookPath, code, key, file);

function oncePerRoom(code: string, file: Blob, go: () => Promise<string>): Promise<string> {
	const byRoom = uploads.get(file) ?? new Map<string, Promise<string>>();
	uploads.set(file, byRoom);
	let upload = byRoom.get(code);
	if (!upload) {
		upload = go();
		// A failed upload is tried again the next time the look is shared; one the check held only
		// after a while, as an admin has to look at it first.
		upload.catch((error: unknown) => {
			if (error instanceof PictureRefused) setTimeout(() => byRoom.delete(code), ASK_AGAIN_MS);
			else byRoom.delete(code);
		});
		byRoom.set(code, upload);
	}
	return upload;
}

async function sendLayers(
	path: (code: string, hash: string) => string,
	code: string,
	key: string,
	file: Blob
): Promise<string> {
	const bytes = new Uint8Array(await file.arrayBuffer());
	const layers = readRoomBackground(JSON.parse(new TextDecoder().decode(bytes))) ?? [];
	const refused = (await Promise.all(layers.map(refusedPicture))).filter((r) => r !== undefined);
	// One its owner still has to answer for goes ahead of one an admin is looking at.
	const first = refused.find(({ state }) => state !== 'asked') ?? refused[0];
	if (first) throw first;
	const hash = await sha256Hex(bytes);
	if (!(await uploadRoomFile(path(code, hash), key, bytes)))
		throw new Error('The room did not take the background');
	return hash;
}

/** Why a layer's own picture can't show yet; the room checks it again when it can't be asked now. */
async function refusedPicture({ picture }: Layer): Promise<PictureRefused | undefined> {
	if (!picture) return undefined;
	const blob = dataUrlBlob(picture);
	const state = await checkPicture(blob).catch(() => 'fine' as const);
	return state === 'fine' ? undefined : new PictureRefused(state, blob);
}

async function send(code: string, key: string, original: Blob): Promise<string> {
	let image = original;
	if (image.size > MAX_ROOM_IMAGE_BYTES || !isRoomImageType(image.type))
		image = await shrinkImage(image, 1280, 0.75);
	if (image.size > MAX_ROOM_IMAGE_BYTES) throw new Error('Picture too large for the room');
	return putRoomImage(code, key, image);
}

/**
 * Puts one picture in the room as it is, with the Storyteller's room key or a player's own
 * phone key (a player's avatar picture, core/sync/room-pictures.ts), and says its name there.
 */
export async function putRoomImage(code: string, key: string, image: Blob): Promise<string> {
	const bytes = new Uint8Array(await image.arrayBuffer());
	const hash = await sha256Hex(bytes);
	// The key goes ahead of the picture in the body, never in the address or a header.
	const response = await fetchWithTimeout(roomImagePath(code, hash), {
		method: 'PUT',
		timeoutMs: SLOW_FETCH_TIMEOUT_MS,
		headers: { 'Content-Type': image.type },
		body: new Blob([`${key}\n`, bytes])
	});
	const state = response.status === PICTURE_HELD_STATUS && readPictureAnswer(await response.json());
	if (state) throw new PictureRefused(state);
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return hash;
}
