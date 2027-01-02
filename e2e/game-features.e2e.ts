import { expect, test } from '@playwright/test';
import { openTableTab, toCall } from './table-rooms.ts';
import { openBand } from './theme.ts';

const ONLY_SOME_GAMES = /storyteller|\bgrim\b/i;

/**
 * A screen every game shares offers only what the game on it uses (Trevor, 2027-01-02: "nomination
 * related stuff only relates to social deduction, not to TTS games"). What each game has is
 * checked in src/lib/core/data/ruleset/features.test.ts; this checks that the screens ask.
 */
test('a table of pieces offers nothing of social deduction @rule-check', async ({
	browser,
	page
}, testInfo) => {
	await page.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	await page.goto('/room');
	const shown = page.getByTestId('room-code').first();
	await expect(shown).toHaveText(/^\s*\d{3} \d{3}\s*$/);
	const code = (await shown.textContent())!.replace(/\s/g, '');
	// A game not chosen yet may be one a Storyteller runs.
	await expect(page.getByTestId('room-storyteller')).toBeVisible();
	// Any game may come next, so the Room says nothing only some games have (Trevor, 2027-01-02).
	await expect(page.getByTestId('room-become')).toHaveText('Become host');
	await expect(page.locator('body')).not.toContainText(ONLY_SOME_GAMES);
	await page.getByTestId('room-open-table').tap();
	await expect(page).toHaveURL(/\/open-table$/);

	const context = await browser.newContext({ ...testInfo.project.use });
	const bob = await context.newPage();
	await bob.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Bob"'));
	await bob.goto(`/join/${code}`);
	await expect(page.getByTestId('open-table-people')).toContainText('Bob');

	await openTableTab(page, 'Theme');
	const theme = page.getByTestId('theme-panel');
	await openBand(theme, 'Icons');
	await expect(theme.getByText('Icon style', { exact: true })).toBeVisible();
	for (const mark of ['Vote', 'Ghost vote', 'Dead', 'Night', 'Poisoned', 'Has nominated'])
		await expect(theme.getByText(mark, { exact: true })).toHaveCount(0);
	await openBand(theme, 'Colours');
	await expect(theme.getByText('Backgrounds', { exact: true })).toBeVisible();
	await expect(theme.getByText('Character types', { exact: true })).toHaveCount(0);

	const call = await toCall(page);
	await expect(page.locator('body')).not.toContainText(ONLY_SOME_GAMES);
	await expect(call.getByText('Frame', { exact: true })).toBeVisible();
	for (const choice of ['Where faces show', 'On the seats', 'In a private talk'])
		await expect(call.getByText(choice, { exact: true })).toHaveCount(0);

	await page.getByRole('tab', { name: 'Players' }).first().tap();
	await expect(page.locator('body')).not.toContainText(ONLY_SOME_GAMES);
	await page.getByRole('button', { name: 'More for Bob' }).tap();
	await expect(page.getByRole('menuitem', { name: 'Remove from room' })).toBeVisible();
	await expect(page.getByRole('menuitem', { name: 'Make host' })).toHaveCount(0);
});
