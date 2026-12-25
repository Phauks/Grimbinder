import { expect, test, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';

// A slow game (plan M198; Trevor, 2026-12-25: "Slow games sound interesting") goes on for weeks,
// so its room is its own: the Storyteller can run other games meanwhile, and nobody in the slow
// one is moved. New game doesn't offer it yet, so the test marks the game slow in storage.

const SLOW = { slow: { days: 2 }, requireName: false };

async function newGame(page: Page): Promise<string> {
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	return new URL(page.url()).pathname;
}

/** The room code on a game's Room page, once the room is there. */
async function roomCode(page: Page, board: string): Promise<string> {
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = page.getByTestId('share-code');
	await expect(code).toHaveText(/^\d{3} \d{3}$/);
	return (await code.textContent())!.replace(/\s/g, '');
}

/** Deletes the game at the top of Home, once it is the one at `board`. */
async function deleteLastGame(page: Page, board: string): Promise<void> {
	await expect(page.getByTestId('last-game')).toHaveAttribute('href', board);
	await page.getByRole('main').getByRole('button', { name: 'Last game options' }).tap();
	await page.getByRole('menuitem', { name: 'Delete game' }).tap();
	await page
		.getByRole('alertdialog', { name: 'Delete this game?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
}

test(
	'a slow game keeps its own room while another game is played, until it is deleted',
	{ tag: '@data-check' },
	async ({ page, browser }, testInfo) => {
		test.slow();
		const slow = await newGame(page);
		const code = await roomCode(page, slow);
		await page.evaluate(
			([id, settings]) => {
				localStorage.setItem(`grim-games:game-settings:v1:${id}`, settings!);
				const room = localStorage.getItem('grim-games-room-host')!;
				localStorage.setItem(`grim-games:slow-room:v1:${id}`, room);
				localStorage.removeItem('grim-games-room-host');
			},
			[slow.split('/').pop()!, JSON.stringify(SLOW)]
		);
		await page.goto('/');
		expect(await roomCode(page, slow)).toBe(code);

		const context = await browser.newContext({ ...testInfo.project.use });
		const phone = await context.newPage();
		await phone.goto(`/join/${code}`);
		await expect(phone.getByTestId('player-status-row')).toBeVisible();

		// Another game gets another room.
		const other = await newGame(page);
		expect(await roomCode(page, other)).not.toBe(code);
		await expect(phone).toHaveURL(new RegExp(`/join/${code}$`));

		// The player's list says which game is the slow one.
		await phone.goto('/join');
		await expect(phone.getByTestId('recent-rooms').getByRole('listitem')).toContainText([
			'Slow game'
		]);
		await phone.goto(`/join/${code}`);
		await expect(phone.getByTestId('player-status-row')).toBeVisible();

		// The slow game opens on its own room again.
		expect(await roomCode(page, slow)).toBe(code);

		// The other game is the last one played. Deleting it leaves the slow game's room be;
		// deleting the slow game closes its room, though no screen of the game is open.
		await page.goto('/');
		await deleteLastGame(page, other);
		await expect(page.getByTestId('last-game')).toHaveAttribute('href', slow);
		await expect(phone.getByTestId('player-status-row')).toBeVisible();
		await deleteLastGame(page, slow);
		await expect(phone.getByRole('alert')).toHaveText('The Storyteller closed this room.');
		await context.close();
	}
);
