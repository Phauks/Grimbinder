import { describe, expect, it } from 'vitest';
import { DEFAULT_COMMUNICATION, STORYTELLER } from './room-voice.ts';
import {
	hostView,
	join,
	newRoom,
	playerView,
	sendMessage,
	setInbox,
	type RoomState
} from './room.ts';
import { signMessage } from './room-messages.ts';
import { completeTransfer } from './room-transfer.ts';
import { deskChats, deskMessage, twoWay } from './storyteller-chat.ts';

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

describe('in a slow game, which keeps the chat for weeks', () => {
	const slow = (r: RoomState): RoomState => ({
		...r,
		gameId: 'g1',
		public: { seats: [], slow: { days: 1, nights: 1 } }
	});
	const chat = () => {
		const r = say(slow(room(true)), 'alex', 'Can I swap?', 1000, 'm1');
		return say(r, STORYTELLER, 'Yes', 2000, 's1');
	};

	it('an edit leaves no old words', () => {
		const edit = { type: 'message-edit', id: 'm1', text: 'Can I move?' } as const;
		const [message] = deskMessage(chat(), 'alex', edit, 3000, '')!.messages!;
		expect(message).toMatchObject({ text: 'Can I move?', edited: true });
		expect(JSON.stringify(message)).not.toContain('swap');
	});

	it('whoever wrote a message deletes it for both, and nobody else does', () => {
		const r = chat();
		const drop = (by: string, id: string, from = r) =>
			deskMessage(from, by, { type: 'message-delete', id }, 3000, '')!;
		expect(playerView(drop(STORYTELLER, 's1'), 'alex').messages).toHaveLength(1);
		expect(deskChats(drop('alex', 'm1')).map((m) => m.id)).toEqual(['s1']);
		for (const [by, id] of [
			['alex', 's1'],
			['sam', 'm1'],
			[STORYTELLER, 'm1']
		])
			expect(drop(by, id)).toBe(r);
		// A game played in an evening keeps the rule it had.
		const evening = say(room(true), 'alex', 'Hi', 1000, 'm1');
		expect(drop('alex', 'm1', evening)).toBe(evening);
	});

	it('notes whose account wrote each, which no device gets', () => {
		const r = signMessage(signMessage(chat(), 'm1', 'acct-a'), 's1', 'acct-b');
		expect(r.messages!.map((m) => m.account)).toEqual(['acct-a', 'acct-b']);
		// It stays through a change, and with the game when someone else runs it.
		const edit = { type: 'message-edit', id: 'm1', text: 'May I swap?' } as const;
		const later = completeTransfer(deskMessage(r, 'alex', edit, 3000, '')!, 'other');
		expect(later.messages!.map((m) => m.account)).toEqual(['acct-a', 'acct-b']);
		for (const sent of [
			deskChats(r),
			hostView(r),
			playerView(r, 'alex'),
			playerView(later, 'alex')
		])
			expect(JSON.stringify(sent)).not.toContain('acct');
		// A game played in an evening notes nothing.
		const evening = say(room(true), 'alex', 'Hi', 1000, 'm1');
		expect(signMessage(evening, 'm1', 'acct-a')).toBe(evening);
	});

	it('goes to nobody who runs the game later, while the player keeps their own', () => {
		const r = completeTransfer(chat(), 'other');
		expect(deskChats(r)).toEqual([]);
		expect(playerView(r, 'alex').messages?.map((m) => m.text)).toEqual(['Can I swap?', 'Yes']);
		// The new Storyteller can't change the old one's either.
		const edit = { type: 'message-edit', id: 's1', text: 'No' } as const;
		expect(deskMessage(r, STORYTELLER, edit, 3000, '')).toBe(r);
		// The same person on another device still has it.
		expect(deskChats(completeTransfer(chat(), 'other', { same: true }))).toHaveLength(2);
	});
});
