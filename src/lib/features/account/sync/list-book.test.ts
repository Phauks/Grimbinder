import { describe, expect, it } from 'vitest';
import { bookOf, changesSince, parseBook, signature, type ListBook } from './list-book.ts';

// Trevor, 2026-12-18: "account sync should sync everything". What a device changed while it
// couldn't tell the account must not be replaced by the account's list.

const at = (id: string, text: string) => ({ id, sig: signature(text) });
const there = (id: string, text: string, rev: number) => ({ ...at(id, text), rev });

const book: ListBook = bookOf(
	'me',
	[at('a', 'one'), at('b', 'two')],
	[there('a', 'one', 3), there('b', 'two', 4)]
);

describe('what changed here since the account was last seen', () => {
	it('sends nothing when nothing changed here', () => {
		const here = [at('a', 'one'), at('b', 'two')];
		const account = [there('a', 'changed there', 7), there('b', 'two', 4)];
		expect(changesSince(book, here, account)).toEqual({ save: [], remove: [] });
	});

	it('sends an item added or changed here, on the revision it was changed from', () => {
		const here = [at('a', 'changed here'), at('b', 'two'), at('c', 'new')];
		const account = [there('a', 'one', 3), there('b', 'two', 4)];
		expect(changesSince(book, here, account).save).toEqual([
			{ id: 'a', baseRev: 3 },
			{ id: 'c', baseRev: 0 }
		]);
	});

	it('sends a change the account already has only once', () => {
		const here = [at('a', 'changed here'), at('b', 'two')];
		const account = [there('a', 'changed here', 5), there('b', 'two', 4)];
		expect(changesSince(book, here, account).save).toEqual([]);
	});

	it('never takes an emptied device for deletes', () => {
		const account = [there('a', 'one', 3), there('b', 'two', 4)];
		expect(changesSince(book, [], account)).toEqual({ save: [], remove: [] });
	});

	it('sends a delete made here, unless the item changed in the account since', () => {
		const deleted = { ...book, gone: ['a', 'b'] };
		const account = [there('a', 'one', 3), there('b', 'changed there', 9)];
		expect(changesSince(deleted, [], account).remove).toEqual(['a']);
	});
});

it('still counts a change the account refused as one to send', () => {
	const here = [at('a', 'too large now'), at('b', 'two'), at('c', 'too large and new')];
	const account = [there('a', 'one', 3), there('b', 'two', 4)];
	const after = bookOf('me', here, account, ['a', 'c'], book);
	expect(changesSince(after, here, account).save).toEqual([
		{ id: 'a', baseRev: 3 },
		{ id: 'c', baseRev: 0 }
	]);
});

it('reads an item the same whichever order its fields were written in', () => {
	expect(signature({ a: 1, b: { c: 2, d: [3] } })).toBe(signature({ b: { d: [3], c: 2 }, a: 1 }));
	expect(signature({ a: 1 })).not.toBe(signature({ a: 2 }));
});

it('reads its own stored form and nothing else', () => {
	expect(parseBook(JSON.parse(JSON.stringify(book)))).toEqual(book);
	expect(parseBook(undefined)).toBeUndefined();
	expect(parseBook({ items: {} })).toBeUndefined();
});
