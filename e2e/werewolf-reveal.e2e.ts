import { expect, test, type Page } from '@playwright/test';
import { toDayOne } from './execution.ts';
import { chooseCollection, chooseGame, chooseScript } from './new-game.ts';
import { pickNumber } from './number-select.ts';
import { openProfile, setPlayerName } from './player-name.ts';

/**
 * Werewolf shows a dead player's card to everyone (Trevor, 2026-12-17: "after a character dies,
 * ... you show their character to town"; Plotkin, https://www.eblong.com/zarf/werewolf.html):
 * the dead seat turns face up on players' phones, and nothing pops up (Trevor picked A).
 */
const sheet = (page: Page) => page.locator('[data-scope="drawer"][data-part="content"]');

async function nameSeat(page: Page, number: number, name: string) {
	await page.getByRole('button', { name: new RegExp(`^Seat ${number}:`) }).tap();
	await sheet(page).getByRole('button', { name: 'Edit player name' }).tap();
	await sheet(page).getByRole('textbox', { name: 'Player name' }).fill(name);
	await sheet(page).getByRole('textbox', { name: 'Player name' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(sheet(page)).toBeHidden();
}

test("a dead player's character shows on players' phones in Werewolf", async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	await page.goto('/new');
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await pickNumber(page, 'Players', 6);
	for (const name of [
		'Werewolf',
		'Add another Werewolf',
		'Seer',
		'Villager',
		'Add another Villager',
		'Add another Villager'
	])
		await page.getByRole('button', { name, exact: true }).tap();
	await page.getByRole('button', { name: 'Build bag' }).tap();
	await expect(page).toHaveURL(`${board}/draw`);
	await page.getByRole('button', { name: 'Deal' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Deal at random?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(page.getByRole('button', { name: 'Deal' })).toBeDisabled();
	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);

	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Ana');
	await phone.keyboard.press('Escape');
	for (const [number, name] of [
		[1, 'Ana'],
		[2, 'Bo'],
		[3, 'Cy'],
		[4, 'Di'],
		[5, 'Ed'],
		[6, 'Flo']
	] as const)
		await nameSeat(page, number, name);
	await toDayOne(page);

	// Bo dies; the town sees who Bo was.
	const bo = page.getByRole('button', { name: /^Seat 2: Bo, / });
	const character = /^Seat 2: Bo, ([\w ]+)/.exec((await bo.getAttribute('aria-label'))!)![1];
	const seat = phone
		.getByRole('img', { name: /^Seat 2: Bo/ })
		.or(phone.getByRole('button', { name: /^Seat 2: Bo/ }));
	await expect(seat).not.toHaveAttribute('aria-label', /Was the/);
	await bo.tap();
	await sheet(page).getByRole('combobox', { name: 'Status: Alive' }).tap();
	await page.getByRole('listbox').getByRole('option', { name: 'The Werewolf', exact: true }).tap();
	await page.keyboard.press('Escape');
	await expect(seat).toHaveAttribute('aria-label', new RegExp(`dead, Was the ${character}`));
	await expect(phone.getByRole('dialog')).toHaveCount(0);
});
