import { addGameFiles } from './game-files.ts';
import { joinCall } from './call-service.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseScript, createGame, toBoard } from './new-game.ts';
import { takeFirstSeat } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { openTab } from './tabs.ts';

// Captions in a game's call, and I sign (Trevor, 2026-12-22: "enabled per user"): each person
// turns them on for themselves, and reads them in a strip at the foot of the game screen. This
// server has no Realtime SFU and no speech model, so the room's messages say it has both, and
// the test says the lines; who may read a line is tested in core/transcribe and worker.

type Message = Record<string, unknown> & { type?: string };

/** Makes the room tell `page` that it has a call and captions; the answer says a line on it. */
async function withCaptions(page: Page) {
	let toPage: ((message: string) => void) | undefined;
	let names: Record<string, string> = {};
	const idOf = (name: string) => Object.keys(names).find((id) => names[id] === name)!;
	await page.routeWebSocket(/\/api\/room\//, (ws) => {
		const server = ws.connectToServer();
		toPage = (message) => ws.send(message);
		server.onMessage((raw) => {
			const message = JSON.parse(String(raw)) as Message;
			if (message.type === 'voice-view' && message.names)
				names = message.names as Record<string, string>;
			if (message.type === 'voice-unavailable')
				ws.send(JSON.stringify({ type: 'voice-ice', iceServers: [] }));
			else if (message.type === 'voice-transcribing')
				ws.send(JSON.stringify({ ...message, available: true }));
			else ws.send(raw);
		});
	});
	let id = 0;
	return {
		agreed: (...who: string[]) =>
			toPage!(
				JSON.stringify({
					type: 'voice-transcribing',
					available: true,
					reading: true,
					kept: false,
					me: false,
					speakers: who.map(idOf)
				})
			),
		say: (who: string, text: string) =>
			toPage!(
				JSON.stringify({
					type: 'voice-transcript',
					line: { id: String(++id), speaker: idOf(who), text, startedAt: 0, endedAt: 0, heardAt: 0 }
				})
			)
	};
}

test('each person turns captions on for themselves, and reads them under every tab', async ({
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
	const host = await withCaptions(page);
	await page.goto(board);

	const context = await browser.newContext({ ...testInfo.project.use });
	const phone = await context.newPage();
	const player = await withCaptions(phone);
	await phone.goto(`/join/${code}`);
	await takeFirstSeat(phone, 'Ann');

	const session = await openPane(page, 'Call');
	await session.getByText('Voice', { exact: true }).tap();
	// Hidden once the Storyteller's own set-up opens over the pane, which it does at once.
	await expect(
		page
			.getByTestId('call-switch')
			.getByRole('checkbox', { name: 'Voice', exact: true, includeHidden: true })
	).toBeChecked();

	// The player's set-up opens before their first call, with each choice off.
	const setup = phone.getByRole('dialog', { name: 'Voice and video' });
	await expect(setup).toBeVisible();
	const seat = phone.getByTestId('grim-seat').first();
	for (const name of ['I sign', 'Show captions', 'Caption my voice']) {
		const own = setup.getByRole('checkbox', { name });
		await expect(own).not.toBeChecked();
	}
	// A signer sees their switch without scrolling, beside the camera's.
	await expect(setup.getByText('I sign', { exact: true })).toBeInViewport({ ratio: 1 });
	// Nor is it under the dialog's buttons, which stay over the end of a long list.
	expect(
		await setup.getByText('I sign', { exact: true }).evaluate((label) => {
			const { left, bottom } = label.getBoundingClientRect();
			return label.contains(document.elementFromPoint(left + 2, bottom - 2));
		})
	).toBe(true);
	await setup.getByText('Show captions', { exact: true }).tap();
	await expect(setup.getByRole('checkbox', { name: 'Show captions' })).toBeChecked();
	await expect(setup.getByRole('checkbox', { name: 'Caption my voice' })).not.toBeChecked();
	await joinCall(phone);

	const strip = phone.getByTestId('call-captions');
	await expect(strip).toHaveText('Nobody else captions their voice yet');
	player.agreed('Storyteller');
	await expect(strip).toHaveText('Captions on for Storyteller');
	const before = { strip: await strip.boundingBox(), seat: await seat.boundingBox() };
	player.say('Storyteller', 'Good morning, everyone. Nobody died last night.');
	for (let i = 0; i < 6; i++) player.say('Storyteller', `The town may talk for ${6 - i} minutes.`);
	await expect(strip.getByText('The town may talk for 1 minutes.')).toBeInViewport();
	// Lines never move the board, and the strip stays on the screen's other tabs.
	expect({ strip: await strip.boundingBox(), seat: await seat.boundingBox() }).toEqual(before);
	const under = (await phone.getByTestId('grim-seat').last().boundingBox())!;
	expect(under.y + under.height).toBeLessThanOrEqual((before.strip?.y ?? 0) + 1);
	await openTab(phone, 'Script');
	await expect(strip).toBeInViewport({ ratio: 0.99 });
	await openTab(phone, 'Chat');
	const box = (await strip.boundingBox())!;
	const chat = (await phone.getByTestId('chat-panel').boundingBox())!;
	expect(chat.y + chat.height).toBeLessThanOrEqual(box.y + 1);

	// The Storyteller has turned nothing on: no strip there until they do.
	await expect(page.getByTestId('call-captions')).toHaveCount(0);
	const theirs = page.getByRole('dialog', { name: 'Voice and video' });
	await expect(theirs).toBeVisible();
	await theirs.getByText('Show captions', { exact: true }).tap();
	await joinCall(page);
	await expect(page.getByTestId('call-captions')).toBeInViewport({ ratio: 0.99 });
	await closePane(page);
	// The board gives up the strip's height: nothing of it is under the strip.
	const top = (await page.getByTestId('call-captions').boundingBox())!.y;
	const bank = (await page.locator('[data-tray]').first().boundingBox())!;
	expect(bank.y + bank.height).toBeLessThanOrEqual(top + 1);
	host.say('Storyteller', 'Is this thing on?');
	await expect(page.getByTestId('call-captions')).toContainText('Is this thing on?');
	await context.close();
});

// Trevor, 2026-12-22, captions on the live site: every place with the call has them, not only
// the grim: the Room, the set-up steps, and the lobby of a game with no Storyteller.
test('captions follow the call from the Room into the set-up, and into a lobby', async ({
	page
}) => {
	test.setTimeout(90_000);
	await addGameFiles(page, 'imposter');
	await page.addInitScript(() => localStorage.setItem('grim-games-room-name', '"Ann"'));
	const room = await withCaptions(page);
	await page.goto('/room');
	const setup = page.getByRole('dialog', { name: 'Voice and video' });
	await setup.getByText('Show captions', { exact: true }).tap();
	await joinCall(page);
	const strip = page.getByTestId('call-captions');
	await expect(strip).toBeInViewport({ ratio: 0.99 });
	await expect(strip).toHaveText('Nobody else captions their voice yet');
	const box = async (of: Locator) => (await of.boundingBox())!;
	// The table gives up the strip's height, so nobody's seat is under it.
	const seat = await box(page.getByTestId('table-seat-0'));
	expect(seat.y + seat.height).toBeLessThanOrEqual((await box(strip)).y + 1);
	const before = await box(strip);
	for (let i = 1; i < 6; i++) room.say('Ann', `Line ${i}`);
	await expect(strip.getByText('Line 5')).toBeInViewport();
	expect(await box(strip)).toEqual(before);

	// The Storyteller's set-up steps: over the buttons, with room kept for it below the page.
	await page.getByTestId('room-become').tap();
	await page
		.getByRole('alertdialog', { name: 'Become the Storyteller?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await page.getByTestId('room-choose-game').tap();
	const choose = page.getByRole('dialog', { name: 'Choose game' });
	await choose.getByRole('button', { name: 'Create game' }).tap();
	await expect(page).toHaveURL(/\/setup$/);
	await expect(strip).toBeInViewport({ ratio: 0.99 });
	const kept = await page.evaluate(() => {
		const bar = document.querySelector('.pinned-bottom')!.getBoundingClientRect().height;
		return parseFloat(getComputedStyle(document.body).paddingBottom) - bar;
	});
	expect(kept).toBeGreaterThanOrEqual(0);

	await createGame(page, 'Imposter', /\/word-games\/wildheart-imposter$/);
	await page.getByTestId('played-on').tap();
	await page.getByRole('option', { name: /Each player’s own device/ }).tap();
	// The same room, so its call goes on.
	await expect(
		page.getByTestId('call-switch').getByRole('checkbox', { name: 'Voice', exact: true })
	).toBeChecked();
	const call = page.getByTestId('table-call');
	await expect(call.getByTestId('call-captions')).toBeVisible();
	await expect(call.getByTestId('call-mic')).toBeVisible();
});
