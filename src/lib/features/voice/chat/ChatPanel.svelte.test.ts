import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import '#lib/ui/base.css';
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';
import ChatPanel from './ChatPanel.svelte';
import { Typists } from './typists.svelte.ts';

const said = (from: string, text: string): ChatLine =>
	({ id: text, from, text, at: 1 }) as ChatLine;

/** What a player's call holds: Town, and private chats with two others. */
class Call {
	you = 'me';
	names = { me: 'Me', ann: 'Ann', ben: 'Ben' };
	pictures = {};
	chat = [said('ben', 'Hello Town')];
	canChat = true;
	spectatorChat = [];
	canSpectatorChat = false;
	privateChats = { ann: [said('ann', 'Psst')] };
	privateTo = ['ann', 'ben'];
	chatRead = {};
	typists = new Typists(() => {});
	openChat = $state<string>();
	markRead(): void {}
}
const callOf = () => new Call() as unknown as VoiceCall;

describe('the chats of a game, where there is no room for their list', () => {
	it('opens on the first and goes to another by its face, with what waits there counted', async () => {
		const screen = await render(ChatPanel, { call: callOf(), layout: 'narrow' });
		await expect.element(screen.getByTestId('chat-line-text')).toHaveTextContent('Hello Town');
		await expect.element(screen.getByRole('button', { name: 'All chats, 1 unread' })).toBeVisible();
		await screen.getByRole('button', { name: 'Ann, 1 unread' }).click();
		await expect.element(screen.getByTestId('chat-line-text')).toHaveTextContent('Psst');
		await expect.element(screen.getByRole('textbox', { name: 'Message Ann' })).toBeVisible();
	});

	it('comes back to the chat that was open, not to Town', async () => {
		const call = callOf();
		const first = await render(ChatPanel, { call, layout: 'narrow' });
		await first.getByRole('button', { name: 'Ben', exact: true }).click();
		await first.unmount();
		const again = await render(ChatPanel, { call, layout: 'narrow' });
		await expect.element(again.getByRole('textbox', { name: 'Message Ben' })).toBeVisible();
	});
});
