import { expect, type Locator, type Page } from '@playwright/test';
import { openTab } from './tabs.ts';

// The Storyteller chat in the chat screen (Trevor, 2026-12-17: chat takes over players'
// messages to the Storyteller, "Yes, as a two-way chat").

/** One chat in a chat screen, from its list (a phone shows the list first). */
export async function openChat(place: Locator, name: string | RegExp): Promise<Locator> {
	const item = place.getByTestId('chat-list-item').filter({ hasText: name });
	if (await item.isVisible()) await item.tap();
	return place.getByTestId('chat-thread');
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
