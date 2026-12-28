import { expect, test } from '@playwright/test';
import { chooseScript, toBoard } from './new-game.ts';
import { setKeyboard } from './on-screen-keyboard.ts';
import { closePane, openPane } from './players.ts';
import { openChat, words } from './storyteller-chat.ts';

// Typing in a chat with the on-screen keyboard open (Trevor, 2026-12-23, on his phone: "Couldn't
// see previously typed message or header"): the chat's name, its newest line and the field all
// stay in what is shown above the keyboard, however far the browser scrolled the page up.

test('a chat keeps its name and newest line in view over the on-screen keyboard', async ({
	page
}) => {
	await page.goto('/new-game');
	await chooseScript(page, 'First Round');
	await page.getByRole('button', { name: 'Create game' }).tap();
	await toBoard(page);
	const board = new URL(page.url()).pathname;
	await page.goto(`${board}/room`);
	await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible();
	await page.goto(board);
	const session = await openPane(page, 'Call');
	await session.getByTestId('call-switch').getByText('Chat', { exact: true }).tap();
	await closePane(page);

	const chat = await openChat(await openPane(page, 'Chat'), 'Town');
	const field = chat.getByRole('textbox');
	// A short chat's line is down by the field, not at the top of an empty screen.
	await field.fill('Hello');
	await field.press('Enter');
	await expect(words(chat, 'Hello')).toBeVisible();
	const [line, room] = [
		(await words(chat, 'Hello').boundingBox())!,
		(await chat.getByTestId('chat-lines').boundingBox())!
	];
	expect(line.y - room.y).toBeGreaterThan(room.y + room.height - line.y - line.height);
	// Long ones: the room takes eight in a row, and they have to run past the shorter chat.
	const long = ' and more words after it, enough of them to fill several rows of the chat'.repeat(
		4
	);
	for (let line = 1; line <= 6; line++) {
		await field.fill(`Line ${line}${long}`);
		await field.press('Enter');
		await expect(words(chat, `Line ${line}`).last()).toBeVisible();
	}
	const name = chat.getByText('Town', { exact: true }).first();
	// Send keeps the field, and with it the keyboard, for the next message.
	await field.fill('The newest');
	await chat.getByRole('button', { name: 'Send', exact: true }).tap();
	const newest = words(chat, 'The newest');
	await expect(newest).toBeVisible();
	await expect(field).toBeFocused();
	for (const scrolled of [0, 0.5, 1]) {
		const shown = await setKeyboard(page, 0.42, scrolled);
		for (const part of [name, newest, field]) {
			await expect
				.poll(async () => (await part.boundingBox())!.y, `scrolled ${scrolled}`)
				.toBeGreaterThanOrEqual(shown.top);
			await expect
				.poll(async () => {
					const box = (await part.boundingBox())!;
					return box.y + box.height;
				}, `scrolled ${scrolled}`)
				.toBeLessThanOrEqual(shown.bottom);
		}
		await expect(newest).toBeInViewport({ ratio: 1 });
	}

	// Closed again, the chat fills its place as before and is still at its newest line.
	await setKeyboard(page, 0);
	await expect(newest).toBeInViewport({ ratio: 1 });
	const bar = page.locator('[data-bottom-bar]');
	if (await bar.count()) await expect(bar.first()).toBeVisible();
});
