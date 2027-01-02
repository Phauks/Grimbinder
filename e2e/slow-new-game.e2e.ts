import { expect, test, type Page } from '@playwright/test';
import { chooseScript, openGameTab } from './new-game.ts';
import { demoRoom, join } from './demo-room.ts';

// New game's Pace card (plan M198; Trevor, 2026-12-25, "Build all seven steps").

const pace = (page: Page) => page.getByTestId('new-game-pace');

async function choose(page: Page, label: string, option: string): Promise<void> {
	await page.getByRole('combobox', { name: label }).tap();
	await page.getByRole('option', { name: option }).tap();
}

test('New game starts a slow game with everyone in the room, and Back keeps it all', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const code = await demoRoom(page);
	const phone = await join(browser, { ...testInfo.project.use }, code, 'Cat');

	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await openGameTab(page, 'Settings');
	const slow = page.getByRole('checkbox', { name: 'Slow game' });
	const standIn = page.getByRole('checkbox', { name: 'Someone can run it if you’re away' });
	const card = pace(page);
	await expect(slow).not.toBeChecked();
	await expect(standIn).toBeDisabled();
	const before = await card.boundingBox();
	await page.getByText('Slow game', { exact: true }).tap();
	await expect(slow).toBeChecked();
	await choose(page, 'A day lasts', '3 days');
	await page.getByText('Someone can run it if you’re away').tap();
	await expect(standIn).toBeChecked();
	expect((await card.boundingBox())!.height).toBe(before!.height);
	if (process.env.SHOTS) await card.screenshot({ path: `/tmp/pace-${testInfo.project.name}.png` });

	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	const id = new URL(page.url()).pathname.split('/')[2];
	const room = () =>
		page.evaluate((id) => {
			const read = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')?.code;
			return [read('grim-games-room-host'), read(`grim-games:slow-room:v1:${id}`)];
		}, id);
	await expect.poll(room).toEqual([undefined, code]);
	const settings = await page.evaluate(
		(id) => JSON.parse(localStorage.getItem(`grim-games:game-settings:v1:${id}`)!),
		id
	);
	expect(settings.slow).toEqual({ days: 3, nights: 1, standIn: true });
	// The player is still in the room, and hears it is a slow game now, and what it keeps.
	const told = phone.getByRole('dialog', { name: 'Slow game' });
	await expect(told).toContainText('choose someone else to run the game');
	await told.getByRole('button', { name: 'Stay in the game' }).tap();
	await expect(told).toBeHidden();
	const list = await phone.context().newPage();
	await expect
		.poll(async () => {
			await list.goto('/join-game');
			return list.getByTestId('recent-rooms').getByRole('listitem').first().textContent();
		})
		.toContain('Slow game');

	// Back drops the game: the room is the usual one again, and the card is as it was.
	const bar = page.getByRole('navigation', { name: 'Setup', exact: true });
	await bar.getByRole('button', { name: 'New game' }).tap();
	await expect(page).toHaveURL(/\/new-game#back$/);
	await openGameTab(page, 'Settings');
	await expect(slow).toBeChecked();
	await expect(page.getByRole('combobox', { name: 'A day lasts' })).toContainText('3 days');
	expect(await room()).toEqual([code, undefined]);
	await expect(phone.getByTestId('player-status-row')).toBeVisible();
	await phone.context().close();
});

test('a game nobody hosts says why it can’t be slow', { tag: '@data-check' }, async ({ page }) => {
	await page.goto('/new-game');
	await openGameTab(page, 'Settings');
	const slow = page.getByRole('checkbox', { name: 'Slow game' });
	await expect(slow).toBeEnabled();
	await choose(page, 'Host', 'Local');
	await expect(slow).toBeDisabled();
	await expect(pace(page).getByText('Played on one device')).toBeVisible();
});
