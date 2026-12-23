import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Titled notes (ui/notes/NoteList): each written in its own row, the title on the first line and
 * the text under it (Trevor, 2026-11-02: "edit them in-line"), kept as focus leaves the row.
 */
type Scope = Locator | Page;

/** The kept notes in a list; a new note not yet written in is `[data-new-note]`. */
export const noteRows = (scope: Scope) => scope.locator('[data-note]');
export const newNoteRow = (scope: Scope) => scope.locator('[data-new-note]');
export const noteTitle = (row: Locator) => row.getByRole('textbox', { name: 'Title' });
export const noteText = (row: Locator) => row.getByRole('textbox', { name: 'Text' });

/** Leaves the note being written, as tapping elsewhere does, which keeps it. */
export async function leaveNote(page: Page): Promise<void> {
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

/** Taps "+ New note" in `scope`, writes in the new row, and leaves it. */
export async function addNote(
	page: Page,
	scope: Scope,
	note: { title?: string; text?: string }
): Promise<void> {
	await scope.getByTestId('new-note').tap();
	const row = newNoteRow(scope);
	if (note.title !== undefined) await noteTitle(row).fill(note.title);
	if (note.text !== undefined) await noteText(row).fill(note.text);
	await leaveNote(page);
}

/** Changes a kept note's text in its row, and leaves it. */
export async function rewriteNote(page: Page, row: Locator, text: string): Promise<void> {
	await noteText(row).fill(text);
	await leaveNote(page);
}

/** Each kept note as "Title: text" ("Untitled", "Hidden" as shown), or the title alone. */
export function noteSummaries(scope: Scope): () => Promise<string[]> {
	return () =>
		noteRows(scope).evaluateAll((rows) =>
			rows.map((row) => {
				const title = row.querySelector('input')?.value.trim() || 'Untitled';
				const body = row.querySelector<HTMLElement>('[role="textbox"]:not(input), p');
				const text = body?.innerText.trim() ?? '';
				return text ? `${title}: ${text}` : title;
			})
		);
}

/** The kept notes in `scope` are these, the newest first (see `noteSummaries`). */
export async function expectNotes(scope: Scope, expected: string[]): Promise<void> {
	await expect.poll(noteSummaries(scope)).toEqual(expected);
}

/**
 * Gives a note to the game or a player from its ⋯ (Trevor, 2026-11-19),
 * where each player shows as their character and name: `to` is "Game" or the player's name.
 */
export async function assignNote(page: Page, row: Locator, to: string): Promise<void> {
	await row.getByRole('combobox', { name: 'Whose note' }).tap();
	await page
		.getByRole('option', { name: to === 'Game' ? 'Game' : new RegExp(to), exact: to === 'Game' })
		.tap();
}

/** Deletes a note from its ⋯, after asking. */
export async function deleteNoteFromMenu(page: Page, row: Locator): Promise<void> {
	await row.getByRole('combobox', { name: 'Whose note' }).tap();
	await page.getByRole('option', { name: 'Delete note' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete this note?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
}

/**
 * Notes save a moment after typing (a debounce, then IndexedDB). A test waits for what is
 * actually stored before it reloads, never a fixed time, which a busy machine can outrun.
 */
export async function storedNotes(page: Page): Promise<{ title: string; hidden: boolean }[]> {
	return page.evaluate(
		() =>
			new Promise((resolve, reject) => {
				const req = indexedDB.open('grim-games-player');
				req.onerror = () => reject(req.error);
				req.onsuccess = () => {
					const db = req.result;
					if (!db.objectStoreNames.contains('notebooks')) {
						db.close();
						resolve([]);
						return;
					}
					const all = db.transaction('notebooks').objectStore('notebooks').getAll();
					all.onsuccess = () => {
						db.close();
						resolve(
							(all.result as { notes: { title: string; hidden: boolean }[] }[]).flatMap((b) =>
								b.notes.map(({ title, hidden }) => ({ title, hidden }))
							)
						);
					};
				};
			})
	);
}
