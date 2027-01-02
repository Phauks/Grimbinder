import { expect, type Browser, type Page } from '@playwright/test';
import { openProfile, setPlayerName } from './player-name.ts';
import { agreeToSlow } from './slow-game.ts';
import { openTab, playerFrame } from './tabs.ts';

/** The demo game on its second day (Features), with a room open: its board, and its code. `towns`: the
 * first of two towns. */
export async function demoRoom(page: Page, game: 'day' | 'towns' = 'day'): Promise<string> {
	await page.goto('/features');
	const demo = () => page.evaluate(() => localStorage.getItem('grim-games:showcase:v1'));
	await expect.poll(demo).toContain('day');
	const id = JSON.parse((await demo())!)[game] as string;
	await page.goto(`/game/${id}/room`);
	const share = page.getByTestId('share-code');
	await expect(share).toHaveText(/^\d{3} \d{3}$/);
	const code = (await share.textContent())!.replace(/\s/g, '');
	await page.goto(`/game/${id}`);
	await expect(page.getByTestId('seat')).toHaveCount(8);
	return code;
}

/**
 * A phone of `name`'s in the room `code`; one that plays a file of the Storyteller's own (`trust`)
 * is asked to trust it first, and one new to a `slow` game is told what that keeps.
 */
export async function join(
	browser: Browser,
	use: object,
	code: string,
	name: string,
	{ trust = false, slow = false } = {}
): Promise<Page> {
	const phone = await (await browser.newContext(use)).newPage();
	await enter(phone, code, name, { trust, slow });
	return phone;
}

/** The same on a device that is already open, as one signed in to an account is. */
export async function enter(
	phone: Page,
	code: string,
	name: string,
	{ trust = false, slow = false } = {}
): Promise<void> {
	await phone.goto(`/join/${code}`);
	if (slow) await agreeToSlow(phone);
	if (trust) {
		const ask = phone.getByRole('dialog', { name: 'This game uses' });
		// The host goes by the game's own word, such as Moderator.
		await ask.getByText(/^I trust these files from the/).tap();
		await ask.getByRole('button', { name: 'Add for this Session' }).tap();
		await expect(ask).toBeHidden();
	}
	await openProfile(phone);
	await setPlayerName(phone, name);
	await phone.keyboard.press('Escape');
	// Where a device ends up depends on when the room's script came: on the Grim if Settings was
	// opened from the game screen, which closes its pane, or still on Script if it was opened
	// before. So every one starts on the Grim.
	await expect(playerFrame(phone).first()).toBeVisible();
	await openTab(phone, 'Grim');
}
