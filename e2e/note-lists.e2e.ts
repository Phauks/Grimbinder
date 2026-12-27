import { openNotes } from './tabs.ts';
import { expect, test, type Locator } from '@playwright/test';
import { expectNotes, leaveNote, newNoteRow, noteText, noteTitle } from './notes.ts';

// Bulleted and numbered lists in a note's text (Trevor, 2026-10-30): no buttons, a list starts
// when it is typed and Enter carries it on. Every titled note (game, player and notebook notes)
// uses the one list, ui/notes/NoteList, written in place; the list rules are tested in core/text/lists.test.ts.
// Its text box is the rich one info cards use (Trevor, 2026-10-31), ui/primitives/RichTextField.

/** The words in a rich text box, a line break as "\n". */
const lines = (box: Locator) => () => box.evaluate((el) => (el as HTMLElement).innerText.trimEnd());

test.beforeEach(async ({ page }) => {
	await page.goto('/play');
	await page.getByRole('button', { name: 'First Round' }).tap({ timeout: 15_000 });
	await openNotes(page);
	await page.getByRole('button', { name: 'New note' }).tap();
});

test('a typed list carries on with Enter and ends on an empty item', async ({ page }) => {
	const sheet = newNoteRow(page);
	const text = noteText(sheet);
	// No list buttons: typing the list is the way to start one.
	await expect(sheet.getByRole('button', { name: /list/i })).toHaveCount(0);

	await text.tap();
	await page.keyboard.type('- Ana claims Card Counter');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Ben claims Piano Player');
	await expect.poll(lines(text)).toBe('- Ana claims Card Counter\n- Ben claims Piano Player');

	// Enter on an empty item ends the list.
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Night 1');
	await expect
		.poll(lines(text))
		.toBe('- Ana claims Card Counter\n- Ben claims Piano Player\nNight 1');

	await page.keyboard.press('Enter');
	await page.keyboard.type('1) Apothecary');
	await page.keyboard.press('Enter');
	await page.keyboard.type('Outlaw');
	await expect
		.poll(lines(text))
		.toBe(
			'- Ana claims Card Counter\n- Ben claims Piano Player\nNight 1\n1) Apothecary\n2) Outlaw'
		);

	// The list is the text itself, so the note keeps it as written.
	await noteTitle(sheet).fill('Claims');
	await leaveNote(page);
	await expectNotes(page, [
		'Claims: - Ana claims Card Counter\n- Ben claims Piano Player\nNight 1\n1) Apothecary\n2) Outlaw'
	]);
});

test('a note has the same formatting tools as an info card', async ({ page }) => {
	const sheet = newNoteRow(page);
	const text = noteText(sheet);
	await text.tap();
	await page.keyboard.type('Ana is ');
	await sheet.getByRole('button', { name: 'Bold' }).tap();
	await page.keyboard.type('evil');
	await expect(text.locator('strong, b')).toHaveText('evil');
	// The tools sit above the words, on the title's line, never inside them.
	const tools = (await sheet.getByRole('toolbar').boundingBox())!;
	const box = (await text.boundingBox())!;
	expect(tools.y + tools.height).toBeLessThanOrEqual(box.y + 1);
	// The note shows the words, not the marks.
	await noteTitle(sheet).fill('Ana');
	await leaveNote(page);
	await expectNotes(page, ['Ana: Ana is evil']);
});
