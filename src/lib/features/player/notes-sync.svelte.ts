/**
 * A player's notes follow their signed-in account (Trevor, 2026-12-18: "account sync should
 * sync everything"), one document per script. Only they can read them there. The notebook the
 * grim cover's Player view uses is the Storyteller's device handed round, so it never goes.
 * Loaded once someone is signed in (account/start.ts).
 */
import { docIdFor } from '#lib/features/account/sync/doc-id.ts';
import { accountSync } from '#lib/features/account/sync/sync.svelte.ts';
import { followList } from '#lib/features/account/sync/synced-list.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { notebooks } from './notebook-store.svelte.ts';
import { readNotebook, type PlayerNotebook } from './notebook.ts';
import { isTableNotebook } from './table-notebook.ts';

const synced = (book: PlayerNotebook) => !isTableNotebook(book.scriptKey);

let following: ReturnType<typeof followNotes> | undefined;
export const notesSync = () => (following ??= followNotes());

/** Follows the account, once this device's notebooks have been read. */
async function followNotes() {
	let books = (await notebooks.all()).filter(synced);
	const list = followList<PlayerNotebook>({
		kind: 'notes',
		linkedKey: 'grim-games:notes-linked',
		setAsideKey: 'grim-games:notes-before-sync',
		docId: (book) => docIdFor('notes-', book.scriptKey),
		toBody: (book) => book,
		fromBody: (body) => readNotebook(body) ?? null,
		asked: (book) => book.notes.length > 0,
		// Both devices may have notes for the same script.
		mergeOnJoin: true,
		current: () => books,
		show(next) {
			const before = books;
			books = next;
			for (const book of next) {
				const was = before.find((b) => b.scriptKey === book.scriptKey);
				if (JSON.stringify(was) === JSON.stringify(book)) continue;
				notebooks.show(book, was).catch((e: unknown) => {
					reportError(e, { area: 'play', notify: false });
				});
			}
		}
	});
	notebooks.onChange((book) => {
		if (!synced(book)) return;
		const before = books;
		const at = books.findIndex((b) => b.scriptKey === book.scriptKey);
		books = at < 0 ? [...books, book] : books.with(at, book);
		list.changed(before, books);
	});
	return {
		...list,
		/** The sheet's no: this device's notes stay where they are and nothing is synced here. */
		skip: () => void accountSync.setEnabled('notes', false)
	};
}
