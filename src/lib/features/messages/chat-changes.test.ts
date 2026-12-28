import { describe, expect, it } from 'vitest';
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import { withoutBlocked } from '#lib/core/protocol/messages/blocked.ts';
import {
	caughtUp,
	chatOf,
	dropLine,
	listLine,
	listRead,
	putEarlier,
	putLine,
	threadsChanged
} from './chat-changes.ts';
import type {
	AccountChat,
	ChatPerson,
	OpenedChat
} from '#lib/core/protocol/messages/messages-protocol.ts';

const person = (id: string): ChatPerson => ({ id, username: id, icon: null });
const line = (id: number, from = 'ann', extra: Partial<ChatLine> = {}): ChatLine => ({
	id: String(id),
	from,
	text: `line ${id}`,
	at: id,
	scope: 'account',
	...extra
});
const opened = (...ids: number[]): OpenedChat => ({
	lines: ids.map((id) => line(id)),
	people: [person('ann')],
	more: true,
	pins: []
});
const chat = (id: string, extra: Partial<AccountChat> = {}): AccountChat => ({
	id,
	kind: 'pair',
	name: '',
	people: [person('ann')],
	members: 2,
	unread: 0,
	...extra
});
const ids = (page: OpenedChat) => page.lines.map((l) => l.id);

describe('a line that arrives', () => {
	it('is added once, however often it comes, and replaced when it changed', () => {
		const once = putLine(opened(9, 10), line(11, 'ben'), person('ben'));
		const twice = putLine(once, line(11, 'ben', { text: 'edited' }), person('ben'));
		expect(ids(twice)).toEqual(['9', '10', '11']);
		expect(twice.lines[2].text).toBe('edited');
		expect(twice.people.map((p) => p.id)).toEqual(['ann', 'ben']);
	});

	it('is left out when it is older than what is shown', () => {
		expect(ids(putLine(opened(9, 10), line(2), person('ann')))).toEqual(['9', '10']);
	});

	it('stays when it came while the chat was still loading, unless deleted since', () => {
		const came = [11, 12].map((id) => ({ line: line(id, 'ben'), by: person('ben') }));
		expect(ids(caughtUp(opened(), came))).toEqual(['11', '12']);
		expect(ids(caughtUp(opened(10, 11), [...came, { deleted: '12' }]))).toEqual(['10', '11']);
	});

	it('joins earlier lines without repeating any', () => {
		expect(ids(putEarlier(opened(9, 10), opened(7, 8, 9)))).toEqual(['7', '8', '9', '10']);
	});
});

describe('pinned lines', () => {
	const pinned = (id: number) => line(id, 'ben', { pinned: true });
	const pins = (page: OpenedChat) => page.pins.map((l) => l.id);

	it('are kept oldest first, one older than what is shown too', () => {
		const page = [pinned(10), pinned(2)].reduce(
			(p, l) => putLine(p, l, person('ben')),
			opened(9, 10)
		);
		expect(pins(page)).toEqual(['2', '10']);
		expect(ids(page)).toEqual(['9', '10']);
		// Who wrote the old one is known, for the list of pinned messages.
		expect(page.people.map((p) => p.id)).toContain('ben');
	});

	it('go when unpinned or deleted, and stay when earlier lines come', () => {
		const page = putLine(opened(9, 10), pinned(10), person('ben'));
		expect(pins(putEarlier(page, opened(7, 8)))).toEqual(['10']);
		expect(pins(putLine(page, line(10, 'ben'), person('ben')))).toEqual([]);
		expect(dropLine(page, '10')).toMatchObject({ pins: [], lines: [{ id: '9' }] });
	});
});

describe('the list', () => {
	const on = { me: 'me', shown: false };
	it('brings a chat with a new line to the top and counts it', () => {
		const chats = [chat('a'), chat('b', { last: line(9), unread: 1 })];
		const next = listLine(chats, 'b', line(10), person('ann'), on);
		expect(next.map((c) => [c.id, c.unread])).toEqual([
			['b', 2],
			['a', 0]
		]);
		// The same line again, as a reaction to it brings, counts no more.
		expect(listLine(next, 'b', line(10), person('ben'), on)[0]).toMatchObject({
			unread: 2,
			lastFrom: { id: 'ann' }
		});
	});

	it("doesn't count your own lines, or one in the chat on the screen", () => {
		const chats = [chat('a')];
		expect(listLine(chats, 'a', line(1, 'me'), person('me'), on)[0].unread).toBe(0);
		expect(listLine(chats, 'a', line(1), person('ann'), { me: 'me', shown: true })[0].unread).toBe(
			0
		);
	});
});

it('leaves out what a blocked person wrote and how they reacted', () => {
	const lines = [
		line(1, 'ann', { reactions: { '👍': ['ben', 'cat'], '😂': ['ben'] } }),
		line(2, 'ben')
	];
	const seen = withoutBlocked(lines, new Set(['ben']));
	expect(seen).toEqual([line(1, 'ann', { reactions: { '👍': ['cat'] } })]);
});

describe("a group's channels in the list", () => {
	const on = { me: 'me', shown: false };
	const channels = (first: number, games: number, muted?: true) => [
		{ id: 'g-1', name: '', unread: first },
		{ id: 'g-1.2', name: 'games', unread: games, ...(muted ? { muted } : {}) }
	];
	const group = (extra: Partial<AccountChat> = {}) =>
		chat('g-1', {
			kind: 'group',
			last: line(9),
			lastIn: 'g-1',
			channels: channels(1, 0),
			unread: 1,
			...extra
		});

	it('are of the group, while they are there', () => {
		const chats = [chat('a'), group()];
		expect(chatOf(chats, 'g-1.2')?.id).toBe('g-1');
		expect(chatOf(chats, 'g-1')?.id).toBe('g-1');
		expect(chatOf(chats, 'g-1.3')).toBeUndefined();
	});

	it('count a new line in its own channel and in the group, which comes to the top', () => {
		const [first] = listLine([chat('a'), group()], 'g-1.2', line(10), person('ann'), on);
		expect(first).toMatchObject({
			id: 'g-1',
			unread: 2,
			lastIn: 'g-1.2',
			channels: channels(1, 1)
		});
		// A reaction to an older line of another channel changes nothing here.
		expect(listLine([first], 'g-1', line(9), person('ann'), on)).toEqual([first]);
	});

	it('stay as they are for a line in a muted one', () => {
		const chats = [chat('a'), group({ channels: channels(1, 0, true) })];
		expect(listLine(chats, 'g-1.2', line(10), person('ann'), on)).toEqual(chats);
	});

	it('are read one at a time', () => {
		const chats = [group({ channels: channels(1, 2), unread: 3 }), chat('a', { unread: 4 })];
		const read = listRead(chats, 'g-1.2');
		expect(read[0]).toMatchObject({ unread: 1, channels: channels(1, 0) });
		expect(read[1].unread).toBe(4);
		expect(listRead(read, 'a')[1].unread).toBe(0);
	});
});

describe('a thread in the list', () => {
	const on = { me: 'me', shown: false };
	const thread = 'g-1.t7';
	const group = chat('g-1', {
		kind: 'group',
		last: line(9),
		channels: [{ id: 'g-1', name: '', unread: 1 }],
		threads: [{ id: thread, name: 'line 7', unread: 0, on: 'g-1' }],
		unread: 1
	});

	it('counts what is new in it, and is read apart from its channel', () => {
		const [now] = listLine([group], thread, line(10), person('ann'), on);
		expect(now).toMatchObject({ unread: 2, lastIn: thread, threads: [{ unread: 1 }] });
		expect(listRead([now], thread)[0]).toMatchObject({ unread: 1, threads: [{ unread: 0 }] });
	});

	it('is called what its message says now', () => {
		const changed = line(7, 'ann', { text: 'Something else' });
		const [now] = listLine([group], 'g-1', changed, person('ann'), on);
		expect(now.threads).toMatchObject([{ id: thread, name: 'Something else' }]);
		expect(now.unread).toBe(1);
	});

	it('is asked for when it is new, loses a message, or loses the one it is on', () => {
		expect(threadsChanged([group], thread)).toBe(false);
		expect(threadsChanged([group], 'g-1.t8')).toBe(true);
		expect(threadsChanged([group], thread, '10')).toBe(true);
		expect(threadsChanged([group], 'g-1', '7')).toBe(true);
		expect(threadsChanged([group], 'g-1', '9')).toBe(false);
		expect(chatOf([group], 'g-1.t8')).toBe(group);
	});
});

describe('an event', () => {
	const joined = line(12, 'cat', { text: '', event: { kind: 'joined' } });

	it('shows in the chat with the people it names, and is nobody’s message in the list', () => {
		const asked = line(12, 'ann', { text: '', event: { kind: 'asked', who: ['dan'] } });
		const page = putLine(opened(11), asked, person('ann'), [person('dan')]);
		expect(ids(page)).toEqual(['11', '12']);
		expect(page.people.map(({ id }) => id)).toEqual(['dan', 'ann']);
		const chats = [chat('a', { last: line(11) }), chat('b')];
		expect(listLine(chats, 'b', joined, person('cat'), { me: 'ben', shown: false })).toEqual(chats);
	});
});
