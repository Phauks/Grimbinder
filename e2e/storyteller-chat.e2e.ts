import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { openProfile, setPlayerName } from './player-name.ts';
import { closePane, openPane } from './players.ts';

// The Storyteller chat (Trevor, 2026-12-17: chat takes over players' messages to the
// Storyteller, "Yes, as a two-way chat"; "Chat directionality is a game rule, that may depend if
// the game is in person or not"). Blood on the Clocktower: one-way at a table, a chat online.
// The room keeps it for the game.

/** One chat in a chat screen, from its list (a phone shows the list first). */
async function openChat(place: Locator, name: string | RegExp): Promise<Locator> {
	const item = place.getByTestId('chat-list-item').filter({ hasText: name });
	if (await item.isVisible()) await item.tap();
	return place.getByTestId('chat-thread');
}

const words = (chat: Locator, text: string) =>
	chat.getByTestId('chat-line-text').filter({ hasText: text });

async function phoneChat(phone: Page): Promise<Locator> {
	await phone.getByRole('tab', { name: /^Chat/ }).tap();
	return openChat(phone.getByTestId('chat-panel'), 'Storyteller');
}

test('players message the Storyteller one-way at a table, and both write once the game is online', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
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
	await openProfile(phone);
	await setPlayerName(phone, 'Ann');
	await phone.keyboard.press('Escape');
	await phone.getByRole('tab', { name: 'Grim' }).tap();
	await phone.getByTestId('grim-seat').first().tap();
	await phone
		.getByRole('alertdialog', { name: 'Sit in Seat 1?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();

	// At a table: the player writes and asks for a word, and sees nothing of it again.
	let mine = await phoneChat(phone);
	await mine.getByRole('textbox').fill('Can I swap seats?');
	await mine.getByText('Request a Storyteller consult', { exact: true }).tap();
	await mine.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(mine.getByRole('textbox')).toHaveValue('');
	await expect(words(mine, 'Can I swap seats?')).toHaveCount(0);

	// The Storyteller reads it, marked, and can't answer.
	let pane = await openPane(page, 'Chat');
	let ann = await openChat(pane, 'Ann');
	await expect(words(ann, 'Can I swap seats?')).toBeVisible();
	await expect(ann.getByTestId('chat-consult')).toBeVisible();
	await expect(ann.getByRole('textbox')).toBeDisabled();
	await closePane(page);

	// Online (here, the Storyteller's Chat on): a chat both ways, the player's earlier message in it.
	const session = await openPane(page, 'Session');
	await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await closePane(page);
	await expect(words(mine, 'Can I swap seats?')).toBeVisible();
	pane = await openPane(page, 'Chat');
	ann = await openChat(pane, 'Ann');
	await ann.getByRole('textbox').fill('After the vote');
	await ann.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(words(ann, 'After the vote')).toBeVisible();
	await closePane(page);
	await expect(words(mine, 'After the vote')).toBeVisible();

	// The room keeps it: a phone that comes back has it all.
	await phone.reload();
	mine = await phoneChat(phone);
	await expect(words(mine, 'Can I swap seats?')).toBeVisible();
	await expect(words(mine, 'After the vote')).toBeVisible();
	await context.close();
});
