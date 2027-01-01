import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';
import ChatThreadTest from './ChatThread.test-support.svelte';
import { Typists } from './typists.svelte.ts';
import type { Conversation } from './conversations.ts';

const told: string[] = [];
const typists = new Typists((chat, stop) => told.push(stop ? `${chat} stop` : chat));
const call = {
	you: 'ann',
	pinLine: () => {},
	names: { ann: 'Ann', ben: 'Ben' },
	pictures: {},
	markRead: () => {},
	typists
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

	it('shows who types where their message then comes, and tells them when you do', async () => {
		const chat = chatWith('room', [said('1', 'Hi all')]);
		const screen = await render(ChatThreadTest, { call, chat });
		await expect.element(screen.getByTestId('chat-typing')).not.toBeInTheDocument();
		typists.add('room', 'ben');
		await expect.element(screen.getByTestId('chat-typing')).toHaveTextContent('Ben is typing');
		typists.add('room', 'cat');
		await expect.element(screen.getByText(/^Ben and .+ are typing$/)).toBeVisible();
		typists.clear();
		await expect.element(screen.getByTestId('chat-typing')).not.toBeInTheDocument();

		told.length = 0;
		await screen.getByRole('textbox').fill('Hello');
		await expect.poll(() => told).toEqual(['room']);
		await screen.getByRole('textbox').fill('');
		await expect.poll(() => told).toEqual(['room', 'room stop']);
		await screen.getByRole('textbox').fill('Hello again');
		await screen.rerender({ call, chat: chatWith('spectators') });
		await expect.poll(() => told).toEqual(['room', 'room stop', 'room', 'room stop']);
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

	it('marks a line for its whole moment when you go there twice', async () => {
		const line = { ...said('1', 'House rules'), pinned: true as const };
		const chat = { ...chatWith('room', [line]), pins: [line] };
		const screen = await render(ChatThreadTest, { call, chat });
		const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
		const goTo = async () => {
			await screen.getByRole('button', { name: 'Pinned messages' }).click();
			await screen.getByTestId('pinned-lines').getByText('House rules').click();
			await expect.element(screen.getByTestId('chat-line').first()).toHaveClass(/marked/);
			return performance.now();
		};
		const first = await goTo();
		await wait(700);
		const second = await goTo();
		// Past the first visit's moment, still inside the second's.
		await wait(first + 1600 - performance.now());
		expect(performance.now() - second).toBeLessThan(1400);
		expect(screen.getByTestId('chat-line').first().element().className).toMatch(/marked/);
		await expect.element(screen.getByTestId('chat-line').first()).not.toHaveClass(/marked/);
	});

	it('gives back what could not be sent while cut off', async () => {
		const chat = chatWith('room');
		let connected = false;
		const cutOff = { ...call, say: () => connected } as unknown as VoiceCall;
		const screen = await render(ChatThreadTest, { call: cutOff, chat });
		const field = screen.getByRole('textbox');
		await field.fill('Who claims Card Counter?');
		await screen.getByRole('button', { name: 'Send' }).click();
		await expect.element(field).toHaveValue('Who claims Card Counter?');
		connected = true;
		await screen.getByRole('button', { name: 'Send' }).click();
		await expect.element(field).toHaveValue('');
	});

	it("offers saved replies in the Storyteller's private chats alone", async () => {
		const host = { ...call, you: STORYTELLER } as unknown as VoiceCall;
		const chat: Conversation = { ...chatWith('ben'), kind: 'private' };
		const screen = await render(ChatThreadTest, { call: host, chat });
		const field = screen.getByRole('textbox');
		await field.fill('Hi Ben.');
		await screen.getByRole('button', { name: 'Good night' }).click();
		await expect.element(field).toHaveValue('Hi Ben. Good night');

		await screen.rerender({ call: host, chat: { ...chat, canSend: false } });
		await expect.element(screen.getByRole('button', { name: 'Good night' })).toBeDisabled();
		await screen.rerender({ call: host, chat: chatWith('room') });
		await expect.element(screen.getByTestId('saved-replies')).not.toBeInTheDocument();
		await screen.rerender({ call, chat });
		await expect.element(screen.getByTestId('saved-replies')).not.toBeInTheDocument();
	});

	it('starts another chat with an empty field', async () => {
		const screen = await render(ChatThreadTest, { call, chat: chatWith('room') });
		await screen.getByRole('textbox').fill('For Town');
		await screen.rerender({ call, chat: chatWith('ben') });
		await expect.element(screen.getByRole('textbox')).toHaveValue('');
	});
});
