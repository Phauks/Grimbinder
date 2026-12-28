import { expect, test } from '@playwright/test';
import { buildBag, setPlayers } from './bag-steps.ts';
import { dealToEveryone } from './deal.ts';
import { pickScript } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { nameSeat } from './seat-name.ts';
import { openTab } from './tabs.ts';

// Your character opens by itself in the middle of the player's board when the Storyteller shows
// characters, and Start game names who hasn't looked (Trevor's pick, 2026-12-23: new players
// missed the minute they have). Who counts as not having looked is unit tested
// (core/sync/seat-roles.test.ts).

test('a player’s character opens on their board, and Start game names who hasn’t looked', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
	await page.goto('/new-game');
	await pickScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	await setPlayers(page, 5);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	for (const name of ['Barkeep', 'Piano Player', 'Deputy', 'Apothecary', 'Outlaw'])
		await page.getByRole('button', { name, exact: true }).and(page.locator('[aria-pressed]')).tap();
	await buildBag(page);
	await expect(page).toHaveURL(`${board}/draw`);

	await page.goto(`${board}/room`);
	await expect(page.getByTestId('share-code')).toHaveText(/^\d{3} \d{3}$/);
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	const join = async (name: string) => {
		const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
		await phone.goto(`/join/${code}`);
		await openProfile(phone);
		await setPlayerName(phone, name);
		await phone.keyboard.press('Escape');
		return phone;
	};
	const alex = await join('Alex');
	const bea = await join('Bea');
	await page.goto(board);
	await nameSeat(page, 1, 'Alex');
	await nameSeat(page, 2, 'Bea');
	await expect(alex.getByTestId('player-status-row')).toHaveAttribute('data-seat', '1');
	await expect(bea.getByTestId('player-status-row')).toHaveAttribute('data-seat', '2');
	await openTab(alex, 'Script');

	await page.goto(`${board}/draw`);
	await dealToEveryone(page, { show: 'phones' });

	// Alex was reading the script: the board comes up with the card, hidden until held.
	const card = alex.getByTestId('character-card');
	await expect(card).toBeVisible();
	const name = card.getByTestId('role-name');
	await expect(name).toBeHidden();
	const box = (await card.boundingBox())!;
	const { width, height } = alex.viewportSize()!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(width);
	expect(box.y + box.height).toBeLessThanOrEqual(height);
	const hold = card.getByTestId('role-hold');
	await hold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
	await expect(name).toHaveText(/Barkeep|Piano Player|Deputy|Apothecary|Outlaw/);
	expect(await card.boundingBox()).toEqual(box);
	await hold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
	await expect(name).toBeHidden();
	// Closed, it stays closed; the status line still opens it.
	await card.getByRole('button', { name: 'Close' }).tap();
	await expect(card).toBeHidden();
	await expect(alex.getByTestId('your-character')).toBeVisible();

	// Bea hasn't looked, and goes from the list once they do.
	await expect(bea.getByTestId('character-card')).toBeVisible();
	await page.goto(board);
	await page
		.getByRole('list', { name: 'Reminder bank' })
		.locator('..')
		.getByRole('button', { name: 'Start game', exact: true })
		.tap();
	const ask = page.getByRole('alertdialog', { name: 'Start the game?' });
	const left = ask.getByTestId('not-looked');
	await expect(left).toHaveText('Bea');
	const beaHold = bea.getByTestId('character-card').getByTestId('role-hold');
	await beaHold.dispatchEvent('pointerdown', { pointerId: 1, isPrimary: true });
	await beaHold.dispatchEvent('pointerup', { pointerId: 1, isPrimary: true });
	await expect(left).toHaveText('None');
});
