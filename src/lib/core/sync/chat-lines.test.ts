import { describe, expect, it } from 'vitest';
import {
	addLine,
	catchUp,
	deleteLine,
	editLine,
	pinLine,
	privatePartner,
	reactLine,
	type ChatLine
} from './chat-lines.ts';
import { PRIVATE, type ChatMessage } from './room-chat.ts';

const line = (id: string, text = 'hi', from = 'ann'): ChatMessage => ({
	id,
	from,
	text,
	at: 1,
	scope: 'town'
});

describe('chat lines on a phone (Trevor, 2026-12-17: replies, reactions, edits with history)', () => {
	it('keeps the newest lines', () => {
		let lines: ChatLine[] = [];
		for (const id of ['a', 'b', 'c']) lines = addLine(lines, line(id), 2);
		expect(lines.map((l) => l.id)).toEqual(['b', 'c']);
	});

	it('keeps every earlier version of an edited line, oldest first', () => {
		let lines: readonly ChatLine[] = [line('a', 'Ann is good')];
		lines = editLine(lines, 'a', 'Ann is evil', 5);
		lines = editLine(lines, 'a', 'Ann is the Outlaw', 9);
		expect(lines[0].text).toBe('Ann is the Outlaw');
		expect(lines[0].history).toEqual([
			{ text: 'Ann is good', at: 5 },
			{ text: 'Ann is evil', at: 9 }
		]);
	});

	it('ignores an edit to a line this phone never got, or one that changes nothing', () => {
		const lines: readonly ChatLine[] = [line('a')];
		expect(editLine(lines, 'zz', 'x', 2)).toBe(lines);
		expect(editLine(lines, 'a', 'hi', 2)).toBe(lines);
	});

	it('counts each person once per reaction, and drops a reaction nobody has left', () => {
		let lines: readonly ChatLine[] = [line('a')];
		lines = reactLine(lines, 'a', 'bob', '👍', true);
		lines = reactLine(lines, 'a', 'bob', '👍', true);
		lines = reactLine(lines, 'a', 'cat', '👍', true);
		expect(lines[0].reactions).toEqual({ '👍': ['bob', 'cat'] });
		lines = reactLine(lines, 'a', 'bob', '👍', false);
		lines = reactLine(lines, 'a', 'cat', '👍', false);
		expect(lines[0].reactions).toEqual({});
	});

	it('pins and unpins a line, and ignores one this phone never got', () => {
		const lines: readonly ChatLine[] = [line('a'), line('b')];
		const pinned = pinLine(lines, 'b', true);
		expect(pinned.map((l) => !!l.pinned)).toEqual([false, true]);
		expect(pinLine(pinned, 'b', true)).toBe(pinned);
		expect(pinLine(pinned, 'b', false)).toEqual(lines);
		expect(pinLine(lines, 'zz', true)).toBe(lines);
	});

	it('finds the other person in a private message from either side', () => {
		const whisper: ChatMessage = { ...line('a'), scope: PRIVATE, to: 'bob' };
		expect(privatePartner(whisper, 'ann')).toBe('bob');
		expect(privatePartner(whisper, 'bob')).toBe('ann');
		expect(privatePartner(line('b'), 'ann')).toBeUndefined();
	});
});

describe('catching up on what the room kept', () => {
	const said = (id: string, at: number, text = id) => ({
		id,
		from: 'ann',
		text,
		at,
		scope: 'town'
	});

	it('puts missed lines where they were said, and none twice', () => {
		const mine = [said('a', 1), said('d', 4)];
		const kept = [said('a', 1), said('b', 2), said('c', 3), said('d', 4)];
		expect(catchUp(mine, kept, 200).map((line) => line.id)).toEqual(['a', 'b', 'c', 'd']);
		expect(catchUp(mine, kept, 2).map((line) => line.id)).toEqual(['c', 'd']);
	});

	it('takes a missed edit and reaction, and keeps the old words this device saw', () => {
		const now = { ...said('a', 1, 'new'), reactions: { '👍': ['bob'] } } as ChatLine;
		const [line] = catchUp([said('a', 1, 'old')], [now], 200);
		expect(line).toMatchObject({ text: 'new', reactions: { '👍': ['bob'] } });
		expect(line.history?.map((old) => old.text)).toEqual(['old']);
		expect(catchUp([], [now], 200)[0].history).toBeUndefined();
	});

	it('leaves only what is kept, where the room keeps it all', () => {
		const mine = [said('a', 1), said('b', 2)];
		expect(catchUp(mine, [said('b', 2)], 200, true)).toEqual([said('b', 2)]);
		expect(deleteLine(mine, 'a')).toEqual([said('b', 2)]);
		expect(deleteLine(mine, 'zz')).toBe(mine);
	});
});
