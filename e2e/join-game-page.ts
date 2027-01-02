/** Join game (plan M273): the room code over your games and one list of every game to join. */
import { expect, type Locator, type Page } from '@playwright/test';

/** The newest games to go back to; `allYourGames` has the rest. */
export const yourGames = (page: Page): Locator => page.getByTestId('your-games');

/** See all, open: every game on the device, each with its delete. */
export async function allYourGames(page: Page): Promise<Locator> {
	await page.getByTestId('all-your-games').tap();
	const sheet = page.getByRole('dialog', { name: 'Your games' });
	await expect(sheet).toBeVisible();
	return sheet;
}

/** Find a game's row for a game, open now or coming up. */
export const foundGame = (page: Page, name: string): Locator =>
	page.getByTestId('find-games').getByRole('row').filter({ hasText: name });

/** Schedule a game: a button in the page's bar, or behind its + on a narrow screen. */
export async function startSchedule(page: Page): Promise<void> {
	const button = page.getByTestId('schedule-game');
	const more = page.getByTestId('host-or-schedule');
	await expect(button.or(more)).toBeVisible();
	if (await more.isVisible()) {
		// Off until the page knows who is signed in.
		await expect(page.getByTestId('game-alerts')).toBeEnabled();
		await more.tap();
		await page.getByRole('menuitem', { name: 'Schedule a game' }).tap();
	} else await button.tap();
}
