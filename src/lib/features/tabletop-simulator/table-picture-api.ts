/** Puts an exported table's pictures online, and takes them away (core/tabletop-simulator/pictures.ts). */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import {
	PICTURE_HELD_STATUS,
	readPictureAnswer,
	type PictureState
} from '#lib/core/protocol/pictures/picture-check.ts';
import {
	TABLE_PICTURES_API,
	type TablePictureAnswer
} from '#lib/core/tabletop-simulator/pictures.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

/** The account has no room left for more pictures. */
export class AccountFullError extends Error {}
/** A suspended account puts nothing online. */
export class SuspendedError extends Error {}

/** The picture's link, or what the picture check says of one that others may not see. */
export async function putTablePicture(
	picture: Blob,
	signal: AbortSignal
): Promise<{ url: string } | { held: PictureState }> {
	const bytes = new Uint8Array(await picture.arrayBuffer());
	const response = await fetchWithTimeout(`${TABLE_PICTURES_API}/${await sha256Hex(bytes)}`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/octet-stream' },
		body: bytes,
		timeoutMs: SLOW_FETCH_TIMEOUT_MS,
		signal
	});
	if (response.status === PICTURE_HELD_STATUS) {
		return { held: readPictureAnswer(await response.json()) ?? 'held' };
	}
	if (response.status === 403) throw new SuspendedError();
	if (response.status === 507) throw new AccountFullError();
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const { path } = (await response.json()) as TablePictureAnswer;
	return { url: new URL(path, location.origin).href };
}

export async function deleteTablePictures(): Promise<void> {
	const response = await fetchWithTimeout(TABLE_PICTURES_API, {
		method: 'DELETE',
		headers: { 'Content-Type': 'application/json' },
		timeoutMs: SLOW_FETCH_TIMEOUT_MS
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
}
