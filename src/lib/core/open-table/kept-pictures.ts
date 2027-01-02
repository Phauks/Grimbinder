/**
 * Pictures from a maker's own device (plan M254). A table file names one `kept:` and the SHA-256
 * of its bytes, which the device has beside its tables, so the file stays small and a picture on
 * many cards is there once. A file that leaves the device has them inside (`packedTableText`).
 */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { isObject } from '#lib/core/data/validate.ts';
import type { RoomImageType } from '#lib/core/sync/room-images.ts';
import { pictureBytes } from '#lib/core/workshop/workshop-pictures.ts';
import type { FilePiece } from './loaded.ts';
import { facesOf } from './pieces.ts';
import type { SavedTable } from './table-file.ts';

/** The largest one picture may be: a sheet of 70 cards, each still readable up close. */
export const MAX_KEPT_BYTES = 4_000_000;

const KEPT = /^kept:([0-9a-f]{64})$/;
export const keptName = (hash: string): string => `kept:${hash}`;
/** The SHA-256 in a picture's name; none for one that is a link. */
export const keptHash = (file: string): string | undefined => KEPT.exec(file)?.[1];

/** The pictures from a device on these pieces, by their SHA-256. */
export const keptIn = (pieces: readonly FilePiece[]): Set<string> =>
	new Set(
		pieces
			.flatMap((piece) => [piece, ...(piece.inside ?? [])].flatMap(facesOf))
			.flatMap(({ picture }) => (picture && keptHash(picture.file)) ?? [])
	);

/** The table as a file to take elsewhere, each of its pictures inside as a `data:` address. */
export const packedTableText = (
	table: SavedTable,
	pictures: Readonly<Record<string, string>>
): string => JSON.stringify(Object.keys(pictures).length ? { ...table, pictures } : table);

export interface PackedPicture {
	hash: string;
	type: RoomImageType;
	bytes: Uint8Array<ArrayBuffer>;
}

/** The pictures inside a file, apart from the rest of it; one that isn't what it says is left out. */
export async function unpacked(
	json: unknown
): Promise<{ table: unknown; pictures: PackedPicture[] }> {
	if (!isObject(json) || !isObject(json.pictures)) return { table: json, pictures: [] };
	const { pictures: packed, ...table } = json;
	const pictures: PackedPicture[] = [];
	for (const [hash, url] of Object.entries(packed as Record<string, unknown>)) {
		const read = typeof url === 'string' ? pictureBytes(url, MAX_KEPT_BYTES) : undefined;
		if (read && (await sha256Hex(read.bytes)) === hash) pictures.push({ hash, ...read });
	}
	return { table, pictures };
}
