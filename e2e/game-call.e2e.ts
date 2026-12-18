import { expect, test } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { closePane, openPane } from './players.ts';

// The call in a game (online play, Trevor 2026-12-17: video is part of the game, no Join or
// Leave; his pick "A: Faces on the seats", with Beside the board as another view). The
// Storyteller starts it from More's Session, and each phone in the room is in it over its own
// room connection. CI has no Realtime SFU, so the call says it is not set up and the microphone
// and camera stay off; media itself is tested in Cloudflare.

test('the Storyteller starts and ends the call; faces show on the board or beside it', async ({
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
	await expect(phone.getByTestId('board-centre-call')).toHaveCount(0);
	await expect(phone.getByTestId('call-views')).toBeVisible();

	const session = await openPane(page, 'Session');
	// Voice and video apart (Trevor, 2026-12-17: "a game can have one but not the other"):
	// either one starts the call.
	const voice = session.getByRole('checkbox', { name: 'Voice', exact: true });
	const video = session.getByRole('checkbox', { name: 'Video', exact: true });
	await expect(voice).not.toBeChecked();
	await expect(video).not.toBeChecked();
	await session.getByText('Voice', { exact: true }).tap();
	await expect(voice).toBeChecked();
	await expect(video).not.toBeChecked();
	await session.getByText('Video', { exact: true }).tap();
	await expect(video).toBeChecked();
	await closePane(page);

	// On the seats: your own face in the middle of the board, your microphone and camera on it,
	// off here as there is no call service.
	const centre = phone.getByTestId('board-centre-call');
	await expect(centre).toBeVisible();
	await expect(centre.getByTestId('call-own-face')).toBeVisible();
	await expect(centre.getByTestId('call-mic')).toBeDisabled();
	await expect(centre.getByTestId('call-camera')).toBeDisabled();
	await expect(phone.getByTestId('grim-seat').first()).toBeVisible();
	await expect(page.getByTestId('board-centre-call')).toBeVisible();

	// Chat is part of the game too: a player's own Chat tab, the Storyteller's Players pane.
	await phone.getByRole('tab', { name: /^Chat/ }).tap();
	await expect(phone.getByTestId('chat-panel')).toBeVisible();
	await phone.getByRole('tab', { name: 'Grim' }).tap();
	const chat = await openPane(page, 'Chat');
	await expect(chat.getByTestId('chat-panel')).toBeVisible();
	await closePane(page);

	// The Faces panel: the frame's shape and a big face on the seat, kept on this phone.
	await phone.getByTestId('call-views').tap();
	const panel = phone.getByTestId('call-faces-panel');
	await expect(panel).toBeVisible();
	await panel.getByText('Square', { exact: true }).tap();
	await expect(centre.getByTestId('call-face')).toHaveAttribute('data-shape', 'square');
	await expect(
		panel.getByRole('radio', { name: 'Big, token small', includeHidden: true })
	).toBeEnabled();

	// Beside the board: the faces move to a column, which says why there is no call here, and
	// the seats' size is off, as only the seats have a token to make room on.
	await panel.getByText('Beside the board', { exact: true }).tap();
	// The board moves into the column, and its panel closes with it.
	await expect(panel).toHaveCount(0);
	await phone.getByTestId('call-views').tap();
	await expect(
		panel.getByRole('radio', { name: 'Big, token small', includeHidden: true })
	).toBeDisabled();
	await phone.keyboard.press('Escape');
	const beside = phone.getByTestId('call-beside');
	await expect(beside).toBeVisible();
	await expect(beside.getByTestId('call-problem')).toHaveText(
		'Voice is not set up on this server.'
	);
	await expect(centre).toHaveCount(0);
	await expect(beside.getByTestId('grim-seat').first()).toBeVisible();

	// Both off again: the call goes from every screen.
	const again = await openPane(page, 'Session');
	await again.getByText('Voice', { exact: true }).tap();
	await expect(phone.getByTestId('call-beside')).toBeVisible();
	await again.getByText('Video', { exact: true }).tap();
	await expect(again.getByRole('checkbox', { name: 'Video', exact: true })).not.toBeChecked();
	await expect(phone.getByTestId('call-beside')).toHaveCount(0);
	await closePane(page);
	await expect(page.getByTestId('board-centre-call')).toHaveCount(0);
	await context.close();
});
