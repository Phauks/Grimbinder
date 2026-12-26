import { expect, test } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { openPane } from './players.ts';
import { openNotes } from './tabs.ts';
import { addNote, expectNotes, noteRows, storedNotes } from './notes.ts';

// Trevor, 2026-12-23 ("A: By day and night"): notes sit under the day or night they were written
// in, newest first, as History has its lines; the Storyteller and players have the same list.
test('notes are listed by day and night, for the Storyteller and for players', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(60_000);
	// The demo game, on Day 2, with two notes written on Night 1.
	const code = await demoRoom(page);
	const notes = (await openPane(page, 'Notes')).getByTestId('game-notes');
	const headings = notes.getByRole('heading');
	await expect(headings).toHaveText(['Night 1']);
	await addNote(page, notes, { title: 'Claim', text: 'Deputy' });
	await expect(headings).toHaveText(['Day 2', 'Night 1']);
	await expectNotes(notes, [
		'Claim: Deputy',
		'Bluffs: Gus was shown Card Counter, Telegraph Operator and Saloon Owner.',
		'Claims: Card Counter, 0'
	]);
	// Closed, a day says how many notes it holds; a new note opens it.
	const today = notes.getByRole('button', { name: 'Day 2' });
	await today.tap();
	await expect(today.getByTestId('section-count')).toHaveText('1');
	await expect(noteRows(notes).first()).toBeHidden();
	await notes.getByTestId('new-note').tap();
	await expect(noteRows(notes).first()).toBeVisible();
	await page.screenshot({ path: `test-results/notes-by-day-${testInfo.project.name}.png` });

	const phone = await join(browser, { ...testInfo.project.use }, code, 'Bea');
	const theirs = await openNotes(phone);
	await addNote(phone, theirs, { title: 'My info', text: 'Card Counter: 0' });
	await expect(theirs.getByRole('heading', { name: 'Day 2' })).toBeVisible();
	await expect.poll(async () => (await storedNotes(phone)).length).toBe(1);
	await phone.reload();
	await openNotes(phone);
	await expect(theirs.getByRole('heading', { name: 'Day 2' })).toBeVisible();
	await expectNotes(theirs, ['My info: Card Counter: 0']);
	// Beside the grim, where Notes stays open, a guess made there shows on that player's notes.
	if (testInfo.project.name === 'tablet') {
		await theirs.getByRole('combobox', { name: 'Show notes on' }).tap();
		await phone.getByRole('option', { name: 'Dev' }).tap();
		await phone.keyboard.press('Escape');
		await addNote(phone, theirs, { text: 'Quiet' });
		await phone.getByTestId('grim-seat').nth(3).tap();
		await phone.getByRole('dialog').getByRole('button', { name: 'Deputy', exact: true }).tap();
		await phone.keyboard.press('Escape');
		await expect(noteRows(theirs).getByRole('img', { name: 'Deputy' })).toBeVisible();
	}
	await phone.context().close();
});
