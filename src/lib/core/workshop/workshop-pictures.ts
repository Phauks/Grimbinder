/**
 * The pictures of a Workshop item (Trevor, 2026-12-24: "they may be script logos and help enrichen
 * content"; mockups-15 B): a logo of its own, shown beside its name, and up to eight others on its
 * page. The Workshop keeps them itself, so none loads from another site, each named by the SHA-256
 * of its bytes and kept once however often the item uses it.
 */
import { isObject } from '#lib/core/data/validate.ts';
import {
	isImageHash,
	isRoomImageType,
	type RoomImageType as PictureType
} from '#lib/core/sync/room-images.ts';

export type { PictureType };

/** The most pictures an item shows, its logo apart. */
export const MAX_PICTURES = 8;
/** The largest one picture may be. */
export const MAX_PICTURE_BYTES = 400_000;
/** The same as a `data:` URL: base64 takes four characters for three bytes. */
const MAX_PICTURE_CHARS = Math.ceil(MAX_PICTURE_BYTES / 3) * 4 + 40;
/** What a publish's pictures add to its longest request. */
export const MAX_PICTURES_CHARS = (MAX_PICTURES + 1) * MAX_PICTURE_CHARS;

/** By hash; in a publish, a new one is its `data:` URL and one the item already has is its hash. */
export interface ItemPictures {
	logo?: string;
	pictures: string[];
}

const DATA_URL = /^data:([a-z/]+);base64,([A-Za-z0-9+/]+={0,2})$/;

const isSent = (value: unknown): value is string =>
	isImageHash(value) ||
	(typeof value === 'string' &&
		value.length <= MAX_PICTURE_CHARS &&
		isRoomImageType(DATA_URL.exec(value)?.[1]));

/** The pictures in a publish, checked for shape and size; undefined when any is wrong. */
export function readPictures(value: unknown): ItemPictures | undefined {
	if (!isObject(value)) return undefined;
	const { logo, pictures } = value;
	if (logo !== undefined && !isSent(logo)) return undefined;
	if (!Array.isArray(pictures) || pictures.length > MAX_PICTURES || !pictures.every(isSent)) {
		return undefined;
	}
	return { ...(logo === undefined ? {} : { logo }), pictures };
}

/** What each type's first bytes are, by their place. */
const STARTS: Readonly<Record<PictureType, readonly (readonly [at: number, bytes: string])[]>> = {
	'image/png': [[0, '\x89PNG\r\n\x1a\n']],
	'image/jpeg': [[0, '\xff\xd8\xff']],
	'image/webp': [
		[0, 'RIFF'],
		[8, 'WEBP']
	]
};

/** A `data:` URL's picture; undefined when its bytes aren't the type it says, or over `most`. */
export function pictureBytes(
	url: string,
	most = MAX_PICTURE_BYTES
): { type: PictureType; bytes: Uint8Array<ArrayBuffer> } | undefined {
	const [, type, base64] = DATA_URL.exec(url) ?? [];
	if (!isRoomImageType(type)) return undefined;
	let text: string;
	try {
		text = atob(base64);
	} catch {
		return undefined;
	}
	const starts = STARTS[type].every(([at, bytes]) => text.startsWith(bytes, at));
	if (!starts || text.length > most) return undefined;
	return { type, bytes: Uint8Array.from(text, (letter) => letter.charCodeAt(0)) };
}

/** Where one of an item's pictures loads from. */
export const picturePath = (id: string, hash: string): string =>
	`/api/workshop/items/${id}/picture/${hash}`;

/** The item and picture a path names; undefined for any other path. */
export function parsePicturePath(path: string): { id: string; hash: string } | undefined {
	const match = /^\/api\/workshop\/items\/([a-z0-9]{10})\/picture\/([0-9a-f]{64})$/.exec(path);
	return match ? { id: match[1], hash: match[2] } : undefined;
}
