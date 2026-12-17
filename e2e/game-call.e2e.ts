import { expect, test } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { closePane, openPane } from './players.ts';

// The call in a game (online play, Trevor 2026-12-17: "i meant actual in-game"; the camera
// tiles as mocked, his pick "Build as mocked"). The Storyteller starts it from More's Session,
// and each phone in the room gets the call over its own room connection. CI has no Realtime SFU,
// so the call says it is not set up and Join stays off; media itself is tested in Cloudflare.

test('the Storyteller starts and ends the call; a player sees it on their Grim tab', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);

	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	await phone.getByRole('tab', { name: 'Grim' }).tap();
	await expect(phone.getByTestId('grim-seat').first()).toBeVisible();
	// No call until the Storyteller starts one: the board is as it always was.
	await expect(phone.getByTestId('call-panel')).toHaveCount(0);

	const session = await openPane(page, 'Session');
	const callSwitch = session.getByRole('checkbox', { name: 'Voice and video' });
	await expect(callSwitch).not.toBeChecked();
	await session.getByText('Voice and video', { exact: true }).tap();
	await expect(callSwitch).toBeChecked();
	await closePane(page);

	// The phone: where it is, its controls, and why it can't join here.
	const call = phone.getByTestId('call-panel');
	await expect(call).toBeVisible();
	await expect(call.getByTestId('call-place')).toHaveText('Town');
	await expect(call.getByTestId('call-problem')).toHaveText('Voice is not set up on this server.');
	await expect(call.getByTestId('call-join')).toBeDisabled();
	await expect(phone.getByTestId('grim-seat').first()).toBeVisible();

	// The Storyteller's tiles head their pane while the call is on.
	const pane = await openPane(page);
	await expect(pane.getByTestId('call-panel')).toBeVisible();
	await expect(pane.getByTestId('call-place')).toHaveText('Town');

	// Off again: the call goes from every screen.
	const again = await openPane(page, 'Session');
	await again.getByText('Voice and video', { exact: true }).tap();
	await expect(again.getByRole('checkbox', { name: 'Voice and video' })).not.toBeChecked();
	await expect(phone.getByTestId('call-panel')).toHaveCount(0);
	await expect(again.getByTestId('call-panel')).toHaveCount(0);
	await context.close();
});
