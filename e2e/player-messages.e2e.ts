import { expect, test } from '@playwright/test';
import {
	closePane,
	openPlayers,
	openPlayerSheet,
	paneIsSheet,
	storytellerPane
} from './players.ts';
import { messageStoryteller, phoneChat, words } from './storyteller-chat.ts';
import { toBoard, chooseScript } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';

// Players' messages to the Storyteller (Trevor, 2026-10-27): "Unilateral messaging to
// storyteller. Combine into a communication menu where notifications from players about bad
// images also goes"; "Players cannot see message once sent"; and on the grim cover, "don't
// show who, but show notifications". Since 2026-12-17 they are the Storyteller chat in the
// chat screen ("Yes, as a two-way chat"), one-way at a table.

test('a player messages the Storyteller, who reads it in their chat; the cover shows only a count', async ({
	page,
	browser
}, testInfo) => {
	// A game, a phone and a round trip of messages, with no single slow step: on CI's tablet
	// project it takes 22-29 s of its 30 s, and timed out in runs 50141410235 and 50138985935.
	test.slow();
	await page.goto('/new');
	await chooseScript(page, 'Trouble Brewing');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	// Players (with its messages) is in the pane by the grim cover, with no button of its own
	// (Trevor, 2026-11-15: "move the players button out of ... and into the header").
	await expect(page.getByTestId('toolbar-messages')).toHaveCount(0);
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	const code = (await page.getByTestId('share-code').textContent())!.replace(/\s/g, '');
	await page.getByRole('link', { name: 'Grimoire' }).tap();
	await expect(page.getByTestId('cover-button')).toBeVisible();

	const phoneContext = await browser.newContext({ ...testInfo.project.use });
	const phone = await phoneContext.newPage();
	await phone.goto(`/join/${code}`);
	await openProfile(phone);
	await setPlayerName(phone, 'Alex');
	await phone.keyboard.press('Escape');

	// The message goes in the phone's chat with the Storyteller, and at a table the phone keeps
	// nothing of it (Trevor, 2026-12-17: one-way in person).
	const chat = await phoneChat(phone);
	// Asked to play fair first (Trevor, 2026-10-27), as everywhere a phone could be misused.
	await expect(chat.getByTestId('fair-play')).toBeVisible();
	await expect(chat.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
	await messageStoryteller(phone, 'Can I swap seats with Sam?', { consult: true });
	// The phone is told it arrived, and nothing more (Trevor, 2026-10-28).
	await expect(phone.getByText('Message delivered to the Storyteller')).toBeVisible();
	await expect(words(chat, 'swap')).toHaveCount(0);
	await expect(
		chat.getByRole('checkbox', { name: 'Request a Storyteller consult', includeHidden: true })
	).not.toBeChecked();

	// The grim cover says a message waits, never who sent it or what it says.
	await page.getByTestId('cover-button').tap();
	const cover = page.getByRole('dialog', { name: 'Screen covered' });
	await expect(cover.getByTestId('cover-inbox')).toHaveText('1 new message');
	await expect(cover).not.toContainText('Alex');
	await expect(cover).not.toContainText('swap');
	await cover.getByRole('button', { name: 'Close' }).tap();
	await expect(cover).toBeHidden();

	// On a phone the pane's button counts it, in the accent colour for a consult (plan M86);
	// beside the board the Players tab does.
	if (await paneIsSheet(page)) {
		const paneButton = page.getByTestId('game-pane-button');
		await expect(paneButton).toHaveAccessibleName('Game, 1 new message');
		await expect(page.locator('.pane-slot [data-warn]')).toHaveText('1');
	}
	// Players shows who has sent something (Trevor, 2026-10-29: Messages folded into Players);
	// a consult makes the count stand out, on the tab and on the player's line.
	const players = await openPlayers(page);
	await expect(
		players
			.getByRole('tablist', { name: 'Game', exact: true })
			.getByRole('tab', { name: /^Players/ })
	).toContainText('1');
	const row = players.getByTestId('room-player').filter({ hasText: 'Alex' });
	await expect(row.getByTestId('room-player-waiting')).toHaveText('1');
	await expect(row.getByTestId('room-player-waiting')).toHaveAttribute('data-warn', '');
	await closePane(page);
	// Their sheet opens their chat with the Storyteller, which has what they sent, marked as a
	// consult; it is read once opened.
	const alexSheet = await openPlayerSheet(page, 'Alex');
	await alexSheet.getByTestId('player-chat').tap();
	const thread = storytellerPane(page).getByTestId('chat-thread');
	await expect(words(thread, 'Can I swap seats with Sam?')).toBeVisible();
	await expect(thread.getByTestId('chat-consult')).toHaveText('Consult requested');
	await page.screenshot({ path: `test-results/storyteller-chat-${testInfo.project.name}.png` });
	await openPlayers(page);
	await expect(row.getByTestId('room-player-waiting')).toHaveCount(0);
	await closePane(page);
	await expect(page.getByRole('button', { name: /new message/ })).toHaveCount(0);
	if (await paneIsSheet(page))
		await expect(page.getByTestId('game-pane-button')).toHaveAccessibleName('Game');
	await page.getByTestId('cover-button').tap();
	await expect(cover.getByTestId('cover-inbox')).toBeHidden();
	await phoneContext.close();
});
