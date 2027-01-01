import { expect, test } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { takeFirstSeat } from './player-name.ts';
import { closePane, openPane } from './players.ts';
import { openChat, phoneChat, words } from './storyteller-chat.ts';

// The Storyteller chat (Trevor, 2026-12-17: chat takes over players' messages to the
// Storyteller, "Yes, as a two-way chat"; "Chat directionality is a game rule, that may depend if
// the game is in person or not"). Last Orders: one-way at a table, a chat online.
// The room keeps it for the game.

test('players message the Storyteller one-way at a table, and both write once the game is online', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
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
	await takeFirstSeat(phone, 'Ann');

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
	const session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await closePane(page);
	await expect(words(mine, 'Can I swap seats?')).toBeVisible();
	pane = await openPane(page, 'Chat');
	ann = await openChat(pane, 'Ann');
	// Each sees that the other types.
	await mine.getByRole('textbox').fill('Also');
	await expect(ann.getByTestId('chat-typing')).toContainText('Ann is typing');
	await mine.getByRole('textbox').fill('');
	await expect(ann.getByTestId('chat-typing')).toHaveCount(0);
	await ann.getByRole('textbox').fill('After the vote');
	await expect(mine.getByTestId('chat-typing')).toContainText('Storyteller is typing');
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

// Saved replies (plan M233, Trevor, 2026-12-31): a row over the field of the Storyteller's
// private chats. One goes into the field, to change before it is sent; the pencil edits them.
test('the Storyteller answers with a saved reply, and changes the list', async ({
	page,
	browser
}, testInfo) => {
	test.setTimeout(120_000);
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
	await takeFirstSeat(phone, 'Ann');

	const session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await closePane(page);

	let ann = await openChat(await openPane(page, 'Chat'), 'Ann');
	const reply = (name: string) =>
		ann.getByTestId('saved-replies').getByRole('button', { name, exact: true });
	const field = ann.getByRole('textbox');
	await reply('Yes').tap();
	await expect(field).toHaveValue('Yes');
	// Another in its place, and nothing sent yet.
	await reply('Nothing for you tonight.').tap();
	await expect(field).toHaveValue('Nothing for you tonight.');
	await expect(ann.getByTestId('chat-line-text')).toHaveCount(0);
	await field.fill('Nothing for you tonight, Ann.');
	await ann.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(words(ann, 'Nothing for you tonight, Ann.')).toBeVisible();

	// The list: one goes, one comes.
	await ann.getByRole('button', { name: 'Edit saved replies' }).tap();
	const editor = page.getByRole('dialog', { name: 'Saved replies' });
	await editor.getByRole('button', { name: 'Delete reply 1', exact: true }).tap();
	await editor.getByRole('button', { name: 'Add a reply' }).tap();
	await editor.getByRole('textbox', { name: 'Reply 5' }).fill('Ask me tomorrow');
	await editor.getByRole('button', { name: 'Confirm' }).tap();
	await expect(editor).toHaveCount(0);
	await expect(reply('Ask me tomorrow')).toBeVisible();
	await expect(reply('Who do you choose tonight?')).toHaveCount(0);
	await closePane(page);

	// The player got the one that was sent, and has no replies of their own to press.
	const mine = await phoneChat(phone);
	await expect(words(mine, 'Nothing for you tonight, Ann.')).toBeVisible();
	await expect(mine.getByTestId('saved-replies')).toHaveCount(0);

	// Kept for the next game too.
	await page.reload();
	ann = await openChat(await openPane(page, 'Chat'), 'Ann');
	await expect(reply('Ask me tomorrow')).toBeVisible();
	await context.close();
});
