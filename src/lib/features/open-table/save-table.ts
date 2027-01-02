/** Takes the table that is out back from the room, as a file for the Library. */
import { fileBooks } from '#lib/core/open-table/books.ts';
import { readSeating } from '#lib/core/open-table/places.ts';
import { TABLE_FORMAT, type SavedTable } from '#lib/core/open-table/table-file.ts';
import { TABLE_KIND } from '#lib/core/open-table/table-kind.ts';
import { withLinks } from '#lib/core/open-table/table-pictures.ts';
import { roomTablePath, TABLE_IN_HAND_STATUS, type WholeTable } from '#lib/core/sync/room-table.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { linksOf } from './kept-links.ts';

export type TableTaken =
	| { ok: true; table: SavedTable; missing: number }
	/** `in-hand`: someone holds cards, which nobody else may see. */
	| { ok: false; why: 'in-hand' | 'failed' };

/** `place` is the room's own id for its table, and `id` and `name` are the new file's. */
export async function takeTable(
	room: { code: string; key: string },
	place: string,
	{ id, name }: Pick<SavedTable, 'id' | 'name'>
): Promise<TableTaken> {
	const answer = await fetchWithTimeout(roomTablePath(room.code), {
		method: 'POST',
		timeoutMs: SLOW_FETCH_TIMEOUT_MS,
		// The key goes in the body, never in the address or a header.
		body: room.key
	}).catch(() => undefined);
	if (answer?.status === TABLE_IN_HAND_STATUS) return { ok: false, why: 'in-hand' };
	const whole = answer?.ok
		? ((await answer.json().catch(() => undefined)) as WholeTable | undefined)
		: undefined;
	if (!whole) return { ok: false, why: 'failed' };
	const from = await linksOf(place);
	// Who sat where stays in the room.
	const seating = readSeating(whole.seating, whole.size);
	const books = fileBooks(whole.books);
	const { pieces, missing } = withLinks(whole.pieces, from?.links ?? {});
	return {
		ok: true,
		missing,
		table: {
			kind: TABLE_KIND,
			format: TABLE_FORMAT,
			id,
			name,
			size: whole.size,
			pieces,
			...(seating ? { seating } : {}),
			...(books.length ? { books } : {}),
			// Opened on another device: whose it is isn't known here.
			...(from?.imported || missing ? { imported: true } : {})
		}
	};
}
