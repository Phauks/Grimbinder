import { expect, test } from '@playwright/test';
import { demoRoom } from './demo-room.ts';
import { openTab } from './tabs.ts';

/**
 * The faults an accessibility review found in the running app (Trevor picked them all,
 * 2026-12-23): what a keyboard, a screen reader, a large text size and Windows high contrast
 * get from a game.
 */

test('a reminder goes from the bank to a seat, and seat to seat, by keyboard', async ({ page }) => {
	await demoRoom(page);
	const bank = page.getByRole('list', { name: 'Reminder bank' });
	const token = bank.getByRole('button', { name: 'Safe reminder' });
	const seat = (n: number) => page.getByRole('button', { name: new RegExp(`^Seat ${n}:`) });
	const on = (n: number) =>
		page.locator(`.chip-slot[data-seat="${n}"]`).getByRole('button', { name: 'Safe reminder' });

	await token.focus();
	await page.keyboard.press('Enter');
	await expect(token).toHaveAttribute('aria-pressed', 'true');
	await seat(6).focus();
	await page.keyboard.press('Enter');
	await expect(on(6)).toHaveCount(1);
	// The key placed it and did not open the seat as well.
	await expect(page.getByRole('dialog')).toHaveCount(0);
	// Whose it is, read out after its name.
	await expect(on(6)).toHaveAccessibleDescription('On Seat 6 (Fay)');

	await on(6).focus();
	await page.keyboard.press('Space');
	await expect(on(6)).toHaveAttribute('aria-pressed', 'true');
	await seat(7).focus();
	await page.keyboard.press('Space');
	await expect(on(7)).toHaveCount(1);
	await expect(on(6)).toHaveCount(0);

	// With nothing in hand the seat opens, as before.
	await seat(6).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('dialog')).toBeVisible();
});

test('the board has a main landmark and a heading', async ({ page }) => {
	await demoRoom(page);
	await expect(page.getByRole('main')).toHaveCount(1);
	await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(
		'Trouble Brewing'
	);
});

test("a screen reader on a player's phone hears who died and the timer @data-check", async ({
	page,
	browser
}, testInfo) => {
	const code = await demoRoom(page);
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	const heard = phone.getByTestId('announcer');
	await expect(phone.getByTestId('players-status')).toContainText('Day 2');
	// Where the game stands on joining is not news.
	await expect(heard).toHaveText('');

	await page.getByRole('button', { name: /^Seat 1:/ }).tap();
	const sheet = page.locator('[data-scope="drawer"][data-part="content"]');
	await sheet.getByRole('combobox', { name: /^Status:/ }).tap();
	await page.getByRole('option', { name: /The Demon/ }).tap();
	await expect(heard).toHaveText('Ana died.');
	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);

	await page.getByRole('button', { name: 'Start timer' }).tap();
	await expect(heard).toHaveText('The timer started.');
});

test('the largest text keeps the day beside the menu and reminders whole', async ({
	page,
	browser
}, testInfo) => {
	const large = () =>
		localStorage.setItem(
			'grim-games:preferences:v1',
			JSON.stringify({ textScale: 1.5, letterSpacing: 0.12, lineSpacing: 1.5 })
		);
	await page.addInitScript(large);
	const code = await demoRoom(page);
	const poisoned = page
		.locator('.chip-slot[data-seat="3"]')
		.getByRole('button', { name: 'Poisoned reminder' })
		.locator('.label');
	await expect(poisoned).toBeVisible();
	expect(await poisoned.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.addInitScript(large);
	await phone.goto(`/join/${code}`);
	// Away from the Grim tab the row offers a seat instead.
	await openTab(phone, 'Grim');
	const status = phone.getByTestId('players-status');
	await expect(status.locator('.title')).toBeVisible();
	await expect(status).toContainText('Day 2');
	const box = (await status.boundingBox())!;
	const day = (await status.locator('.title').boundingBox())!;
	expect(day.x).toBeGreaterThanOrEqual(box.x);
	expect(day.x + day.width).toBeLessThanOrEqual(box.x + box.width);
});

test('Windows high contrast keeps team colours and marks the chosen tab', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await demoRoom(page);
	const rim = (label: string, seat: number) =>
		page
			.locator(`.chip-slot[data-seat="${seat}"]`)
			.getByRole('button', { name: `${label} reminder` })
			.evaluate((el) => getComputedStyle(el).borderTopColor);
	// The Fortune Teller's Red Herring is a good character's, the Poisoner's Poisoned an evil one's.
	expect(await rim('Red Herring', 1)).not.toBe(await rim('Poisoned', 3));
	const chosen = page.getByRole('tab', { selected: true }).first();
	await expect(chosen).toHaveCSS('outline-style', 'solid');
	await expect(page.getByRole('tab', { selected: false }).first()).toHaveCSS(
		'outline-style',
		'none'
	);
});
