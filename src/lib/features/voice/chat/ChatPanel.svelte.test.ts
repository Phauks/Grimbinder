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

describe('the chats of a game, where there is no room for their list beside one', () => {
	it('opens on the list, and Back counts what waits in the other chats', async () => {
		const screen = await render(ChatPanel, { call: callOf(), layout: 'narrow' });
		await expect.element(screen.getByTestId('chat-thread')).not.toBeInTheDocument();
		// Ann wrote, so she comes before Ben; Town stays first.
		const rows = screen.getByTestId('chat-list-item');
		expect(rows.elements().map((row) => row.getAttribute('data-chat'))).toEqual([
			'room',
			'ann',
			'ben'
		]);
		await rows.first().click();
		await expect.element(screen.getByTestId('chat-line-text')).toHaveTextContent('Hello Town');
		await expect.element(screen.getByRole('textbox', { name: 'Message Town' })).toBeVisible();
		const back = screen.getByRole('button', { name: 'All chats, 1 unread' });
		await expect.element(back).toHaveFocus();
		await back.click();
		// The keyboard is where it was in the list.
		await expect.element(rows.first()).toHaveFocus();
		await screen.getByRole('button', { name: /^Ann/ }).click();
		await expect.element(screen.getByTestId('chat-line-text')).toHaveTextContent('Psst');
	});

	it('comes back to the chat that was open, not to the list', async () => {
		const call = callOf();
		const first = await render(ChatPanel, { call, layout: 'narrow' });
		await first.getByRole('button', { name: /^Ben/ }).click();
		await first.unmount();
		const again = await render(ChatPanel, { call, layout: 'narrow' });
		await expect.element(again.getByRole('textbox', { name: 'Message Ben' })).toBeVisible();
	});

	it('goes to the list when the open chat is gone', async () => {
		const call = callOf();
		call.openChat = 'someone who left';
		const screen = await render(ChatPanel, { call, layout: 'narrow' });
		await expect.element(screen.getByTestId('chat-list-item').first()).toBeVisible();
	});

	it('has no Back where the list is beside the chat', async () => {
		const screen = await render(ChatPanel, { call: callOf(), layout: 'wide' });
		await expect.element(screen.getByTestId('chat-line-text')).toHaveTextContent('Hello Town');
		await expect.element(screen.getByTestId('chat-back')).not.toBeInTheDocument();
	});
});
