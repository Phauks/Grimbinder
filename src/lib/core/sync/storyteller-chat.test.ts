import { describe, expect, it } from 'vitest';
import { DEFAULT_COMMUNICATION, STORYTELLER } from './room-voice.ts';
import { join, newRoom, playerView, sendMessage, setInbox, type RoomState } from './room.ts';
import { deskMessage, twoWay } from './storyteller-chat.ts';

// The Storyteller chat both ways (Trevor, 2026-12-17: "Yes, as a two-way chat"; "Chat
// directionality is a game rule, that may depend if the game is in person or not").

/** A room whose Storyteller's app takes messages, with Alex and Sam, one way or both. */
function room(both: boolean): RoomState {
	let r = setInbox(newRoom('hash'), true);
	for (const m of ['alex', 'sam']) r = join(r, m)!;
	return deskMessage(r, STORYTELLER, { type: 'storyteller-two-way', on: both }, 0, '')!;
}

const say = (r: RoomState, by: string, text: string, at: number, id: string, replyTo?: string) =>
	by === STORYTELLER
		? deskMessage(r, by, { type: 'storyteller-message', memberId: 'alex', text, replyTo }, at, id)!
		: sendMessage(r, by, text, at, id, undefined, replyTo);

describe('the game decides which way the Storyteller chat goes', () => {
	it('Blood on the Clocktower: one-way at a table, two-way online', () => {
		expect(twoWay(DEFAULT_COMMUNICATION, false)).toBe(false);
		expect(twoWay(DEFAULT_COMMUNICATION, true)).toBe(true);
		const chatty = {
			...DEFAULT_COMMUNICATION,
			storyteller: { inPerson: 'two-way', online: 'two-way' }
		} as const;
		expect(twoWay(chatty, false)).toBe(true);
	});
});

describe('one-way', () => {
	it('the Storyteller cannot write, and a phone never sees its own message', () => {
		let r = say(room(false), 'alex', 'Can I swap seats?', 1000, 'm1');
		expect(say(r, STORYTELLER, 'Yes', 2000, 's1')).toBe(r);
		const view = playerView(r, 'alex');
		expect(view.messages).toBeUndefined();
		expect(view.twoWay).toBeUndefined();
		// Nor change it, since they can't see it.
		r = deskMessage(r, 'alex', { type: 'message-edit', id: 'm1', text: 'Never mind' }, 3000, '')!;
		expect(r.messages![0].text).toBe('Can I swap seats?');
	});
});

describe('two-way', () => {
	it('both write; each phone sees only its own chat', () => {
		let r = say(room(true), 'alex', 'Can I swap seats?', 1000, 'm1');
		r = say(r, STORYTELLER, 'Yes, after the vote', 2000, 's1', 'm1');
		r = sendMessage(r, 'sam', 'Hello', 2500, 'm2');
		const alex = playerView(r, 'alex');
		expect(alex.twoWay).toBe(true);
		expect(alex.messages?.map((m) => m.text)).toEqual(['Can I swap seats?', 'Yes, after the vote']);
		expect(alex.messages?.[1]).toMatchObject({ fromStoryteller: true, replyTo: 'm1' });
		expect(playerView(r, 'sam').messages?.map((m) => m.text)).toEqual(['Hello']);
	});

	it('only the writer edits a line, and its old words stay in its history', () => {
		let r = say(room(true), 'alex', 'Can I swap?', 1000, 'm1');
		expect(
			deskMessage(r, STORYTELLER, { type: 'message-edit', id: 'm1', text: 'No' }, 2000, '')
		).toBe(r);
		r = deskMessage(
			r,
			'alex',
			{ type: 'message-edit', id: 'm1', text: 'Can I swap seats?' },
			2000,
			''
		)!;
		expect(r.messages![0]).toMatchObject({
			text: 'Can I swap seats?',
			history: [{ text: 'Can I swap?', at: 2000 }]
		});
	});

	it('both react; another player cannot reach the chat', () => {
		let r = say(room(true), 'alex', 'Can I swap seats?', 1000, 'm1');
		const react = (by: string, on: boolean) =>
			deskMessage(r, by, { type: 'message-react', id: 'm1', emoji: '👍', on }, 0, '')!;
		r = react(STORYTELLER, true);
		expect(r.messages![0].reactions).toEqual({ '👍': [STORYTELLER] });
		expect(react('sam', true)).toBe(r);
		r = react(STORYTELLER, false);
		expect(r.messages![0].reactions).toEqual({});
	});

	it('either side pins a message and unpins it; another player cannot', () => {
		let r = say(room(true), 'alex', 'Can I swap seats?', 1000, 'm1');
		const pin = (by: string, on: boolean) =>
			deskMessage(r, by, { type: 'message-pin', id: 'm1', on }, 0, '')!;
		expect(pin('sam', true)).toBe(r);
		r = pin(STORYTELLER, true);
		expect(r.messages![0].pinned).toBe(true);
		expect(pin('alex', true)).toBe(r);
		expect(pin('alex', false).messages![0]).not.toHaveProperty('pinned');
	});

	it('a player cannot write as the Storyteller', () => {
		const r = room(true);
		expect(
			deskMessage(r, 'alex', { type: 'storyteller-message', memberId: 'sam', text: 'Hi' }, 0, 'x')
		).toBeUndefined();
	});
});
