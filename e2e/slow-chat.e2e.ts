import { expect, test, type Locator, type Page } from '@playwright/test';
import { demoRoom, join } from './demo-room.ts';
import { closePane, openPane } from './players.ts';
import { makeSlow } from './slow-game.ts';
import { openChat, toChatList, words } from './storyteller-chat.ts';
import { openTab } from './tabs.ts';

// A slow game's messages wait for whoever is away, private ones too (plan M198; Trevor,
// 2026-12-25: "Yes, keep private chat"), and everyone is told so before they join and where they
// write. Who gets what, and when it goes, is in worker/room-slow-chat.test.ts.

const chats = (phone: Page) => phone.getByTestId('chat-panel');

async function send(chat: Locator, text: string): Promise<void> {
	await chat.getByRole('textbox').fill(text);
	await chat.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(words(chat, text)).toBeVisible();
}

test('a private message waits for a player who is away, and its writer deletes it for both', async ({
	page,
	browser
}, testInfo) => {
	test.slow();
	const code = await demoRoom(page);
	const board = new URL(page.url()).pathname;
	await makeSlow(page, board, { standIn: true });
	await page.goto(board);
	const call = await openPane(page, 'Call');
	// On from the start: a slow game is played by text.
	const chatOn = call.getByRole('checkbox', { name: 'Chat', exact: true });
	await expect(chatOn).toBeChecked();

	const use = testInfo.project.use;
	const dev = await join(browser, use, code, 'Dev', { slow: true });
	const cat = await join(browser, use, code, 'Cat', { slow: true });
	await openTab(cat, 'Chat');
	const devAway = dev.url();
	await toChatList(chats(cat));
	await expect(chats(cat).getByTestId('chat-list-item').filter({ hasText: 'Dev' })).toBeVisible();
	await dev.goto('about:blank');

	const toDev = await openChat(chats(cat), 'Dev');
	await expect(toDev).toContainText(
		'Kept until a week after the game. Only you and Dev can read it.'
	);
	await send(toDev, 'Are you the Outlaw?');
	await send(toDev, 'Oops');

	await dev.goto(devAway);
	await openTab(dev, 'Chat');
	const fromCat = await openChat(chats(dev), 'Cat');
	await expect(words(fromCat, 'Are you the Outlaw?')).toBeVisible();
	await dev.screenshot({ path: testInfo.outputPath('kept.png') });

	// Deleted by its writer, it goes from both; the other person's can't be deleted.
	const own = toDev.getByTestId('chat-line').filter({ hasText: 'Oops' });
	const wide = (await chats(cat).getAttribute('class'))!.includes('wide');
	await words(toDev, 'Oops').tap();
	if (wide) {
		await own.getByRole('button', { name: 'More' }).tap();
		await cat.getByRole('menuitem', { name: 'Delete' }).tap();
	} else await cat.getByTestId('chat-line-actions').getByRole('button', { name: 'Delete' }).tap();
	await cat
		.getByRole('alertdialog', { name: 'Delete this message?' })
		.getByRole('button', { name: 'Confirm' })
		.tap();
	await expect(words(toDev, 'Oops')).toHaveCount(0);
	await expect(words(fromCat, 'Oops')).toHaveCount(0);

	// What was read stays read when the game is opened again.
	await dev.reload();
	await openTab(dev, 'Chat');
	await toChatList(chats(dev));
	const row = chats(dev).getByTestId('chat-list-item').filter({ hasText: 'Cat' });
	await expect(row).toContainText('Are you the Outlaw?');
	await expect(row).not.toHaveAccessibleName(/unread/);

	// Turning chat off deletes it all, so the Storyteller is asked first.
	const off = page.getByRole('alertdialog', { name: 'Turn off chat?' });
	await call.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await off.getByRole('button', { name: 'Cancel' }).tap();
	await expect(chatOn).toBeChecked();
	await call.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await off.getByRole('button', { name: 'Confirm' }).tap();
	await expect(chatOn).not.toBeChecked();
	await call.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await expect(chatOn).toBeChecked();
	await dev.reload();
	await openTab(dev, 'Chat');
	await toChatList(chats(dev));
	await expect(row).not.toContainText('Are you the Outlaw?');
	for (const phone of [cat, dev]) await phone.context().close();
});

test('players already in the room are told when its game becomes a slow one', async ({
	page,
	browser
}, testInfo) => {
	// 15 s alone, and past its 30 s on a busy runner (#2651, 2027-01-02).
	test.slow();
	const code = await demoRoom(page);
	const board = new URL(page.url()).pathname;
	const phone = await join(browser, testInfo.project.use, code, 'Cat');
	await makeSlow(page, board, { standIn: true });
	await page.goto(board);
	const sheet = phone.getByRole('dialog', { name: 'Slow game' });
	await expect(sheet).toContainText('are kept until a week after it ends.');
	await expect(sheet).toContainText('the players can choose someone else to run the game.');
	await phone.screenshot({ path: testInfo.outputPath('told.png') });
	await sheet.getByRole('button', { name: 'Stay in the game' }).tap();
	await expect(sheet).toBeHidden();
	await phone.reload();
	await expect(phone.getByTestId('players-status')).toBeVisible();
	await expect(sheet).toBeHidden();
	await closePane(page);
	await phone.context().close();
});
