import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';
import ChatThreadTest from './ChatThread.test-support.svelte';
import type { Conversation } from './conversations.ts';

const call = {
	you: 'ann',
	pinLine: () => {},
	names: { ann: 'Ann', ben: 'Ben' },
	pictures: {},
	markRead: () => {}
} as unknown as VoiceCall;
const said = (id: string, text: string): ChatLine => ({ id, from: 'ben', text, at: 1 }) as ChatLine;
const chatWith = (id: string, lines: ChatLine[] = []): Conversation => ({
	id,
	kind: 'room',
	title: 'Town',
	subtitle: 'Everyone in Town',
	lines,
	canSend: true,
	unread: 0,
	people: ['ben']
});

describe('one chat', () => {
	it('keeps what you are typing while others write and join', async () => {
		const screen = await render(ChatThreadTest, { call, chat: chatWith('room') });
		const field = screen.getByRole('textbox');
		await field.fill('Hello Ben, what');
		await screen.rerender({ call, chat: chatWith('room', [said('1', 'Hi all')]) });
		await expect.element(screen.getByText('Hi all')).toBeVisible();
		await expect.element(field).toHaveValue('Hello Ben, what');
	});

	it('goes to a pinned line, fetching the earlier ones when it is an old one', async () => {
		const old = { ...said('1', 'House rules'), pinned: true as const };
		const chat = { ...chatWith('room', [said('3', 'Hi')]), pins: [old] };
		const pages = [[said('2', 'Before')], [old]];
		const kept = {
			profileOf: () => null,
			mayDelete: () => false,
			onDelete: () => {},
			onBlock: () => {},
			attach: [],
			onCard: () => {},
			cardOver: () => false,
			refOf: () => ({ chat: 'room', line: '1' }),
			earlier: async () => {
				chat.lines = [...(pages.shift() ?? []), ...chat.lines];
				await screen.rerender({ call, chat: { ...chat }, kept });
			}
		};
		const screen = await render(ChatThreadTest, { call, chat, kept });
		await screen.getByRole('button', { name: 'Pinned messages' }).click();
		await screen.getByTestId('pinned-lines').getByText('House rules').click();
		await expect.element(screen.getByTestId('chat-line').first()).toHaveClass(/marked/);
		await expect.element(screen.getByTestId('pinned-lines')).not.toBeInTheDocument();
	});

	it('starts another chat with an empty field', async () => {
		const screen = await render(ChatThreadTest, { call, chat: chatWith('room') });
		await screen.getByRole('textbox').fill('For Town');
		await screen.rerender({ call, chat: chatWith('ben') });
		await expect.element(screen.getByRole('textbox')).toHaveValue('');
	});
});
