import { expect, test, type Locator } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { takeFirstSeat } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { openChat } from './storyteller-chat.ts';
import { openTab } from './tabs.ts';

// The call in a game (online play, Trevor 2026-12-17: video is part of the game, no Join or
// Leave; his pick "A: Faces on the seats", with Beside the board as another view). The
// Storyteller starts it from the pane's Call view, and each phone in the room is in it over its own
// room connection. CI has no Realtime SFU, so the call says it is not set up and the microphone
// and camera stay off; media itself is tested in Cloudflare.

test('the Storyteller starts and ends the call; faces show on the board or beside it', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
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
	await openTab(phone, 'Grim');
	await expect(phone.getByTestId('grim-seat').first()).toBeVisible();
	// No call until the Storyteller starts one: the board is as it always was.
	await expect(phone.getByTestId('board-centre-call')).toHaveCount(0);

	const session = await openPane(page, 'Call');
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
	// Record is beside them, off where the room can't record (Trevor, 2026-12-22: "should be
	// pro"); recording itself is tested in Cloudflare.
	await expect(session.getByRole('checkbox', { name: 'Record', exact: true })).toBeDisabled();
	await closePane(page);

	// On the seats: your own face in the middle of the board, as this phone has no seat, and
	// your microphone and camera in the bar, off here as there is no call service.
	const centre = phone.getByTestId('board-centre-call');
	await expect(centre).toBeVisible();
	const ownFace = centre.getByTestId('call-own-face');
	await expect(ownFace).toBeVisible();
	await expect(phone.getByTestId('call-mic')).toBeDisabled();
	await expect(phone.getByTestId('call-camera')).toBeDisabled();
	await expect(centre.getByRole('button', { name: /microphone|camera/i })).toHaveCount(0);
	// Joining is said on your face while it lasts, and not once the call says it can't start.
	await expect(ownFace.getByTestId('call-waiting')).toBeEmpty();
	await expect(phone.getByTestId('grim-seat').first()).toBeVisible();
	await expect(page.getByTestId('board-centre-call')).toBeVisible();

	// The Call view opens this phone's voice and video set-up, and is marked while something is
	// wrong; there is no first-call set-up in the way here, as the call can't start.
	await expect(phone.getByTestId('call-setup')).toHaveCount(0);
	await openTab(phone, 'Call');
	const own = phone.getByTestId('call-view');
	await expect(phone.getByRole('tab', { name: 'Call 1' })).toBeVisible();
	// A player sees what the Storyteller set for the room, and can't change it (Trevor,
	// 2026-12-23: "Players should be allowed to see this, but not edit").
	await expect(own.getByRole('heading')).toHaveText([
		'Where You Talk',
		'Room Settings',
		'Only for you'
	]);
	const set = own.getByTestId('call-switch');
	for (const [name, checked] of Object.entries({ Voice: true, Video: true, Chat: false })) {
		await expect(set.getByRole('checkbox', { name, exact: true })).toBeChecked({ checked });
	}
	for (const part of ['Accusation', 'Defence', 'Vote'])
		await expect(set.getByRole('combobox', { name: part, exact: true })).toHaveText('Everyone');
	await expect(set.locator('input:enabled, button:enabled')).toHaveCount(0);
	// Each part closes and opens on its own.
	await own.getByRole('button', { name: 'Room Settings' }).tap();
	await expect(set).toBeHidden();
	await expect(own.getByTestId('call-setup-open')).toBeVisible();
	await own.getByRole('button', { name: 'Room Settings' }).tap();
	await expect(set).toBeVisible();
	// Each person's own yes to being recorded, kept in place and off while nothing is recorded.
	await expect(own.getByRole('checkbox', { name: 'Record my voice' })).toBeDisabled();
	await expect(own.getByRole('checkbox', { name: 'Record my camera' })).toBeDisabled();
	// The Recordings page opens from here once this device has a recording to play.
	await expect(own.getByRole('button', { name: 'Your recordings' })).toBeDisabled();
	await expect(phone.getByTestId('live-mark')).toHaveCount(0);
	await own.getByRole('button', { name: 'Microphone and camera, needs attention' }).tap();
	const setup = phone.getByRole('dialog', { name: 'Voice and video' });
	await expect(setup.getByTestId('call-mic-device')).toBeVisible();
	await expect(setup.getByTestId('call-check')).toBeEnabled();
	await expect(setup.getByTestId('call-problem')).toHaveText('Voice isn’t set up on this server.');
	await setup.getByRole('button', { name: 'Close' }).tap();
	await expect(setup).toHaveCount(0);

	// Chat is part of the game too: in the Players of a player's pane and of the Storyteller's.
	await openTab(phone, 'Chat');
	await expect(phone.getByTestId('chat-panel')).toBeVisible();
	await openTab(phone, 'Grim');
	const chat = await openPane(page, 'Chat');
	await expect(chat.getByTestId('chat-panel')).toBeVisible();
	await closePane(page);

	// The Call view's own half: the frame's shape and a big face on the seat, kept on this phone.
	await openTab(phone, 'Call');
	// Its choices fit the pane: none is cut at its right edge (tester report, 2026-12-20).
	expect(
		await own.evaluate(({ parentElement: box }) => box!.scrollWidth - box!.clientWidth)
	).toBeLessThanOrEqual(0);
	await own.getByText('Square', { exact: true }).tap();
	await expect(
		own.getByRole('radio', { name: 'Big, token small', includeHidden: true })
	).toBeEnabled();
	await openTab(phone, 'Grim');
	await expect(ownFace.getByTestId('call-face')).toHaveAttribute('data-shape', 'square');

	// Beside the board: the faces move to a column, which says why there is no call here, and
	// the seats' size is off, as only the seats have a token to make room on.
	await openTab(phone, 'Call');
	await own.getByText('Beside the board', { exact: true }).tap();
	await expect(
		own.getByRole('radio', { name: 'Big, token small', includeHidden: true })
	).toBeDisabled();
	await openTab(phone, 'Grim');
	const beside = phone.getByTestId('call-beside');
	await expect(beside).toBeVisible();
	await expect(beside.getByTestId('call-problem')).toHaveText('Voice isn’t set up on this server.');
	await expect(centre).toHaveCount(0);
	await expect(beside.getByTestId('grim-seat').first()).toBeVisible();

	// Under the board: the same faces and the same reason, below the seats, with the board
	// still whole on the screen.
	await openTab(phone, 'Call');
	await own.getByText('Under the board', { exact: true }).tap();
	await openTab(phone, 'Grim');
	await expect(beside.getByTestId('call-problem')).toBeInViewport({ ratio: 1 });
	const top = (part: Locator) => part.boundingBox().then((box) => box!.y);
	expect(await top(beside.getByTestId('call-problem'))).toBeGreaterThan(
		await top(beside.getByTestId('grim-seat').first())
	);

	// Both off again: the call goes from every screen.
	const again = await openPane(page, 'Call');
	await again.getByText('Voice', { exact: true }).tap();
	await expect(phone.getByTestId('call-beside')).toBeVisible();
	await again.getByText('Video', { exact: true }).tap();
	await expect(again.getByRole('checkbox', { name: 'Video', exact: true })).not.toBeChecked();
	await expect(phone.getByTestId('call-beside')).toHaveCount(0);
	await closePane(page);
	await expect(page.getByTestId('board-centre-call')).toHaveCount(0);
	await context.close();
});

// Trevor, 2026-12-17: "even if voice and video is on, having chat on is still a storyteller
// decision". Chat is a switch of its own, and works with the call off.
test("the Storyteller's Chat switch: chat with no call, and none once it is off", async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(90_000);
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.goto(board);

	// A seated player, with Chat in their pane.
	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	await phone.goto(`/join/${code}`);
	await takeFirstSeat(phone, 'Ann');

	const session = await openPane(page, 'Call');
	const chatSwitch = session.getByRole('checkbox', { name: 'Chat', exact: true });
	await expect(chatSwitch).not.toBeChecked();
	await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(chatSwitch).toBeChecked();
	await expect(session.getByRole('checkbox', { name: 'Voice', exact: true })).not.toBeChecked();
	await expect(session.getByRole('checkbox', { name: 'Video', exact: true })).not.toBeChecked();
	await closePane(page);

	// No call: no faces on the board, but Town's chat works.
	await expect(phone.getByTestId('board-centre-call')).toHaveCount(0);
	await openTab(phone, 'Chat');
	const town = await openChat(phone.getByTestId('chat-panel'), 'Town');
	await town.getByRole('textbox').fill('Anyone there?');
	await town.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(
		town.getByTestId('chat-line-text').filter({ hasText: 'Anyone there?' })
	).toBeVisible();

	const chat = await openChat(await openPane(page, 'Chat'), 'Town');
	await expect(
		chat.getByTestId('chat-line-text').filter({ hasText: 'Anyone there?' })
	).toBeVisible();
	await closePane(page);

	// Chat off: nobody can type.
	const again = await openPane(page, 'Call');
	await again.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(again.getByRole('checkbox', { name: 'Chat', exact: true })).not.toBeChecked();
	await closePane(page);
	await expect(town.getByRole('textbox')).toBeDisabled();
	await context.close();
});
