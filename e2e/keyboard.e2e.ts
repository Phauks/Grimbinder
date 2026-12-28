import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectAccessible } from './accessible.ts';
import { signIn } from './admin.ts';
import { demoRoom } from './demo-room.ts';
import { expectNothingCovered } from './occlusion.ts';
import { menuButton } from './shell.ts';

// The app without a finger or a mouse (WCAG 2.2: 2.1.1 Keyboard, 2.4.3 Focus Order): what a
// button opens takes the focus, so a screen reader reads it and Tab goes on inside it, and
// Escape closes it and gives the focus back to the button.

/** What is open on top: an overlay hides the ones under it from screen readers, so from roles too. */
const topLayer = (page: Page) =>
	page
		.getByRole('dialog')
		.or(page.getByRole('alertdialog'))
		.or(page.getByRole('menu'))
		.filter({ visible: true })
		.last();

/** Opens what `button` opens with Enter, checks it, and closes it with Escape. */
async function openAndClose(page: Page, button: Locator) {
	// A button waiting for the account to load can't take the focus yet.
	await expect(button).toBeEnabled();
	await button.focus();
	await page.keyboard.press('Enter');
	const layer = topLayer(page);
	await expect(layer).toBeVisible();
	const focused = () =>
		layer.evaluate((el) => el === document.activeElement || el.contains(document.activeElement));
	await expect.poll(focused, 'the focus moves into it').toBe(true);
	await expectAccessible(page);
	await page.keyboard.press('Tab');
	expect(await focused(), 'Tab stays inside it').toBe(true);
	await page.keyboard.press('Escape');
	// Its button is out of reach until it has closed.
	await expect(button).toBeFocused();
}

const named = (page: Page, name: string | RegExp) =>
	page.getByRole('button', { name, exact: typeof name === 'string' }).first();

test('the board: every sheet and dialog opens and closes by keyboard', async ({ page }) => {
	await demoRoom(page);
	for (const name of [/^Seat 1:/, 'Info tokens', 'Script', 'Share', /^Day timer/])
		await openAndClose(page, named(page, name));
});

test('a dialog over a sheet gives the focus back to its button in the sheet', async ({ page }) => {
	await demoRoom(page);
	await named(page, /^Seat 1:/).focus();
	await page.keyboard.press('Enter');
	const action = page.getByRole('button', { name: /^Actions for / }).first();
	await openAndClose(page, action);
	await page.keyboard.press('Escape');
	await expect(action).toBeHidden();
	await expect(named(page, /^Seat 1:/)).toBeFocused();
});

test('the room and its guides open and close by keyboard', async ({ page }) => {
	await page.goto('/room');
	await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).tap();
	await openAndClose(page, named(page, 'Share'));
	await page.goto('/game-designer');
	await openAndClose(page, named(page, 'File guide'));
});

test('Friend settings open and close by keyboard', async ({ page }) => {
	await page.goto('/account');
	await signIn(page, `keys-${crypto.randomUUID()}@example.com`);
	await page.goto('/friends');
	await openAndClose(page, named(page, 'Friend settings'));
});

test('the Feedback window opens from the menu, with its buttons over what scrolls', async ({
	page
}) => {
	await page.goto('/library');
	await openAndClose(page, menuButton(page));
	await menuButton(page).tap();
	await page.getByRole('button', { name: 'Submit feedback' }).tap();
	const dialog = page.getByRole('dialog', { name: 'Feedback' });
	await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
	await expectAccessible(page);
	await expectNothingCovered(page, dialog.locator('.modal-actions'));
	await dialog.getByRole('button', { name: 'Cancel', exact: true }).tap();
	await expect(dialog).toBeHidden();
});
