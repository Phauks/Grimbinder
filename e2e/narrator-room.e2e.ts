import { expect, test, type Page } from '@playwright/test';
import { buildBag, setPlayers } from './bag-steps.ts';
import { chooseCollection, chooseGame, chooseScript, openGameTab } from './new-game.ts';
import { addGameFiles } from './game-files.ts';
import { join } from './demo-room.ts';
import { openChat } from './storyteller-chat.ts';

/**
 * A game the app runs, with a room open (Trevor, 2026-12-23: features in the right sidebar must be
 * "enabled or useable by players in non botc games if set up that way in settings"): its device
 * runs the room as a Storyteller's does, so its pane has the players, the chat and the call's
 * switches, and phones follow its nights, days and deaths.
 */

/** A Players view of the pane: in the rail, or on a phone under the bar's Players. */
async function openView(page: Page, name: 'Players' | 'Chat' | 'Call') {
	const view = page.getByRole('tab', { name: new RegExp(`^${name}`) });
	if (!(await view.count())) await page.getByRole('tab', { name: /^Players/ }).tap();
	await view.last().tap();
}

test('phones follow a game the app runs, and its device turns their chat and call on', async ({
	page,
	browser
}, info) => {
	const phone = info.project.name === 'phone';
	await addGameFiles(page, 'werewolf');
	await page.goto('/new-game');
	await chooseGame(page, 'Werewolf');
	await chooseCollection(page, 'Werewolf');
	await chooseScript(page, 'Classic Werewolf');
	await openGameTab(page, 'Settings');
	await page.getByRole('combobox', { name: 'Host' }).tap();
	await page.getByRole('option', { name: /^The app \(Beta\)/ }).tap();
	await page.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/game\/[\w-]+\/setup$/);
	const board = new URL(page.url()).pathname.replace(/\/setup$/, '');
	await setPlayers(page, 6);
	for (const name of [
		'Werewolf',
		'Add another Werewolf',
		'Seer',
		'Villager',
		'Add another Villager',
		'Add another Villager'
	])
		await page.getByRole('button', { name, exact: true }).tap();
	await page.goto(`${board}/room`);
	const share = page.getByTestId('share-code');
	await expect(share).toHaveText(/^\d{3} \d{3}$/);
	const code = (await share.textContent())!.replace(/\s/g, '');
	await page.goto(`${board}/setup`);
	await buildBag(page);
	await expect(page).toHaveURL(`${board}/draw`);
	const ann = await join(browser, info.project.use, code, 'Ann', { trust: true });
	await page.getByRole('button', { name: 'Deal to everyone' }).tap();
	await expect(ann.getByTestId('player-status-row')).toContainText('Setup');

	await page.goto(board);
	// Its Players view has who joined, on their seat; the rest were dealt to on this device.
	await openView(page, 'Players');
	await expect(page.getByTestId('table-person')).toHaveText(/Ann/);
	// It runs the room, so its Call view turns the chat on for everyone.
	await openView(page, 'Call');
	await page.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(page.getByRole('checkbox', { name: 'Chat', exact: true })).toBeChecked();

	// The phone follows the night and the day.
	const start = page.getByTestId('narrator').getByRole('button', { name: 'Start', exact: true });
	const status = ann.getByTestId('player-status-row');
	await page.getByRole('tab', { name: phone ? 'Table' : 'Turn', exact: true }).tap();
	await start.tap();
	await expect(status).toContainText('Night 1');
	const skip = page.getByRole('button', { name: 'Skip' });
	const startDay = page.getByRole('button', { name: 'Start the day' });
	await expect(async () => {
		if (await skip.isVisible()) await skip.tap({ timeout: 1000 });
		await expect(startDay).toBeVisible({ timeout: 500 });
	}).toPass();
	await startDay.tap();
	await expect(status).toContainText('Day 1');

	// A player's line reaches the table's device, by day.
	await openView(ann, 'Chat');
	const town = await openChat(ann.getByTestId('chat-panel'), 'Town');
	await town.getByRole('textbox').fill('It was the baker');
	await town.getByRole('button', { name: 'Send', exact: true }).tap();
	await openView(page, 'Chat');
	const table = await openChat(page.getByTestId('chat-panel'), 'Town');
	await expect(table).toContainText('It was the baker');

	// Who died shows on the phone.
	if (phone) await page.getByRole('tab', { name: 'Table', exact: true }).tap();
	await page.getByTestId('table-seat-5').tap();
	if (phone) await ann.getByRole('tab', { name: 'Grim', exact: true }).tap();
	await expect(ann.getByRole('button', { name: /^Seat 6.*dead/i })).toBeVisible();
});
