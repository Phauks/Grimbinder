import { expect, type Locator, type Page } from '@playwright/test';
import { openTab } from './tabs.ts';
import { openPane } from './players.ts';

// The Storyteller chat in the chat screen (Trevor, 2026-12-17: chat takes over players'
// messages to the Storyteller, "Yes, as a two-way chat").

/** Goes to the list of chats, which a phone or a pane shows in place of an open one. */
export async function toChatList(place: Locator): Promise<void> {
	const back = place.getByTestId('chat-back');
	await expect(back.or(place.getByTestId('chat-list-item')).first()).toBeVisible();
	if (await back.isVisible()) await back.tap();
}

/** One chat in a chat screen, from its list. */
export async function openChat(place: Locator, name: string | RegExp): Promise<Locator> {
	await toChatList(place);
	await place.getByTestId('chat-list-item').filter({ hasText: name }).tap();
	return place.getByTestId('chat-thread');
}

/** The Storyteller's chat with a player, in the pane's Chat (Trevor, 2026-12-24: not from Players). */
export async function playerChat(page: Page, name: string): Promise<Locator> {
	const pane = await openPane(page, 'Chat');
	return openChat(pane.getByTestId('chat-panel'), name);
}

/** The room's rules of conduct, under every chat in the list. */
export async function openConduct(chats: Locator): Promise<Locator> {
	await toChatList(chats);
	await chats.getByTestId('chat-conduct-open').tap();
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
