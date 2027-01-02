/**
 * A rulebook's PDF on its way from the host's device to the room, and from there to everyone who
 * reads it (Trevor, 2027-01-02, picked "Those, plus files shared in a room"), a part at a time.
 */
import { sha256Hex } from '#lib/core/codes/hash.ts';
import {
	BOOK_PART_BYTES,
	MAX_BOOK_BYTES,
	MAX_BOOK_NAME,
	type BookFile
} from '#lib/core/open-table/books.ts';
import { roomBookPartPath } from '#lib/core/sync/room-table.ts';
import { uploadRoomFile } from '#lib/features/room/room-file.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';

/** Why a file can't be shared, before any of it is sent. */
export async function wrongWith(file: File): Promise<'large' | 'other' | undefined> {
	if (file.size > MAX_BOOK_BYTES) return 'large';
	const start = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer());
	return start.includes('%PDF-') ? undefined : 'other';
}

/** What a book is called when nobody says: its file's name. */
export const nameOfFile = ({ name }: File): string =>
	name
		.replace(/\.pdf$/i, '')
		.replaceAll('_', ' ')
		.trim()
		.slice(0, MAX_BOOK_NAME);

/** Puts the file in the room; none when the room didn't take all of it. */
export async function sendBook(
	file: File,
	room: { code: string; key: string },
	onshare: (share: number) => void
): Promise<BookFile | undefined> {
	const parts: string[] = [];
	for (let at = 0; at < file.size; at += BOOK_PART_BYTES) {
		const bytes = new Uint8Array(await file.slice(at, at + BOOK_PART_BYTES).arrayBuffer());
		const hash = await sha256Hex(bytes);
		const path = roomBookPartPath(room.code, hash);
		if (!(await uploadRoomFile(path, room.key, bytes, 'application/octet-stream')))
			return undefined;
		parts.push(hash);
		onshare(Math.min(1, (at + bytes.length) / file.size));
	}
	return { parts };
}

/** The whole file again; throws when a part of it can't be had, or isn't what was sent. */
export async function fetchBook(
	{ parts }: BookFile,
	code: string,
	onshare: (share: number) => void,
	signal: AbortSignal
): Promise<ArrayBuffer> {
	const whole: ArrayBuffer[] = [];
	for (const hash of parts) {
		const answer = await fetchWithTimeout(roomBookPartPath(code, hash), {
			timeoutMs: SLOW_FETCH_TIMEOUT_MS,
			signal
		});
		const bytes = await answer.arrayBuffer();
		if (!answer.ok || (await sha256Hex(new Uint8Array(bytes))) !== hash)
			throw new TypeError('A part of the rulebook is missing');
		whole.push(bytes);
		onshare(whole.length / parts.length);
	}
	return new Blob(whole).arrayBuffer();
}
