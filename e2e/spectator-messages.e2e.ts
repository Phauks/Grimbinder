import { expect, test } from '@playwright/test';
import { closePane, openPlayers, openPlayerSheet, paneButton, storytellerPane } from './players.ts';
import { messageStoryteller, words } from './storyteller-chat.ts';
import { toBoard, chooseScript } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';

// Trevor (2026-11-03): "allow storyteller to enable or disable spectators from messaging the
// storyteller. messages would come in under player tab, in a separate Spectator section";
// "spectators would end up being ppl who joined the game but do not have seats". Grim view is
// now given to a phone in the room (2026-11-16), so it writes as that phone does. Since
// 2026-12-17 the messages are the Storyteller chat ("Yes, as a two-way chat").

test('spectators message the Storyteller, under Spectators, until it is turned off', async ({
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

	// A phone in the room with no seat is a spectator.
	const phone = await (await browser.newContext({ ...testInfo.project.use })).newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex');
	await phone.keyboard.press('Escape');
	const chat = await messageStoryteller(phone, 'Can I watch from here?');
	await expect(phone.getByText('Message delivered to the Storyteller')).toBeVisible();

	// Players: the spectators have their own section, apart from the seats.
	await page.goto(board);
	const players = await openPlayers(page);
	await expect(
		players.getByRole('list', { name: 'Players', exact: true }).getByRole('listitem')
	).not.toContainText(['Alex']);
	const spectators = players.getByTestId('room-spectators');
	await expect(spectators.getByTestId('room-player')).toHaveText([/Alex\s*No seat/]);
	await expect(
		spectators
			.getByTestId('room-player')
			.filter({ hasText: 'Alex' })
			.getByTestId('room-player-waiting')
	).toHaveText('1');
	await closePane(page);
	// Their sheet opens their chat with the Storyteller, which has it.
	await (await openPlayerSheet(page, 'Alex')).getByTestId('player-chat').tap();
	const thread = storytellerPane(page).getByTestId('chat-thread');
	await expect(words(thread, 'Can I watch from here?')).toBeVisible();

	// The Storyteller turns them off in Game settings (Trevor, 2026-11-16): the spectator may not send now.
	await closePane(page);
	await paneButton(page, 'Session', 'Game settings');
	const settings = page.getByRole('dialog', { name: 'Game settings' });
	await settings.getByRole('tab', { name: 'Players’ devices' }).tap();
	const allow = settings.getByRole('checkbox', {
		name: 'Spectators can message',
		includeHidden: true
	});
	await expect(allow).toBeChecked();
	await settings.getByText('Spectators can message', { exact: true }).tap();
	await expect(allow).not.toBeChecked();
	await expect(chat.getByRole('textbox')).toBeDisabled();

	// And back on.
	await settings.getByText('Spectators can message', { exact: true }).tap();
	await expect(allow).toBeChecked();
	await expect(chat.getByRole('textbox')).toBeEnabled();
	await settings.getByRole('button', { name: 'Close' }).tap();
	// What they sent stays.
	await (await openPlayerSheet(page, 'Alex')).getByTestId('player-chat').tap();
	await expect(words(thread, 'Can I watch from here?')).toHaveCount(1);
	await closePane(page);
	await phone.context().close();
});
