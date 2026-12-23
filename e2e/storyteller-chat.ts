import { expect, type Locator, type Page } from '@playwright/test';
import { openTab } from './tabs.ts';

// The Storyteller chat in the chat screen (Trevor, 2026-12-17: chat takes over players'
// messages to the Storyteller, "Yes, as a two-way chat").

/** One chat in a chat screen, from its list, or from the faces along a phone's or a pane's top. */
export async function openChat(place: Locator, name: string | RegExp): Promise<Locator> {
	await place
		.locator('[data-testid="chat-list-item"], [data-testid="chat-strip-item"]')
		.filter({ hasText: name })
		.tap();
	return place.getByTestId('chat-thread');
}

/** The room's rules of conduct, under every chat in the list: behind the arrow where faces are. */
export async function openConduct(page: Page, chats: Locator): Promise<Locator> {
	const all = chats.getByTestId('chat-strip-list');
	const row = page.getByTestId('chat-conduct-open');
	await expect(all.or(row)).toBeVisible();
	if (await all.isVisible()) await all.tap();
	await row.tap();
	return chats.getByTestId('chat-conduct');
}

/** A chat's lines with these words. */
export const words = (chat: Locator, text: string) =>
	chat.getByTestId('chat-line-text').filter({ hasText: text });

/** A phone's chat with the Storyteller, on its Chat tab. */
export async function phoneChat(phone: Page): Promise<Locator> {
	await openTab(phone, 'Chat');
	return openChat(phone.getByTestId('chat-panel'), 'Storyteller');
}

/** Writes to the Storyteller from a phone's Chat tab, perhaps asking for a consult. */
export async function messageStoryteller(
	phone: Page,
	text: string,
	{ consult = false } = {}
): Promise<Locator> {
	const chat = await phoneChat(phone);
	await chat.getByRole('textbox').fill(text);
	if (consult) await chat.getByText('Request a Storyteller consult', { exact: true }).tap();
	await chat.getByRole('button', { name: 'Send', exact: true }).tap();
	await expect(chat.getByRole('textbox')).toHaveValue('');
	return chat;
}
