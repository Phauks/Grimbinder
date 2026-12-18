import { describe, expect, it } from 'vitest';
import {
	addTown,
	parseTownId,
	removeTown,
	renameTown,
	TOWN_NAME_MAX,
	townId,
	townsView,
	type TownBook
} from './room-towns.ts';

// Public Town in Players (Trevor, 2026-12-18: "Public Town will need some sort of name, for
// example, if there were two").

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const C = 'c'.repeat(24);

describe('room towns', () => {
	it('numbers each new display with the lowest number free', () => {
		let book: TownBook = {};
		book = addTown(addTown(addTown(book, A), B), C);
		expect([book[A].n, book[B].n, book[C].n]).toEqual([1, 2, 3]);
		book = addTown(removeTown(book, B), 'd'.repeat(24));
		expect(book['d'.repeat(24)].n).toBe(2);
	});

	it('keeps a display it already lists as it is', () => {
		const book = renameTown(addTown({}, A), A, 'Table');
		expect(addTown(book, A)).toBe(book);
	});

	it('renames a display, trimmed and cut to length; blank gives its number back', () => {
		let book = addTown({}, A);
		book = renameTown(book, A, '  Living room TV  ');
		expect(book[A]).toEqual({ n: 1, name: 'Living room TV' });
		expect(renameTown(book, A, 'x'.repeat(99))[A].name).toHaveLength(TOWN_NAME_MAX);
		expect(renameTown(book, A, '   ')[A]).toEqual({ n: 1 });
	});

	it('ignores a rename or removal of a display it does not list', () => {
		const book = addTown({}, A);
		expect(renameTown(book, B, 'x')).toBe(book);
		expect(renameTown(book, A, 3)).toBe(book);
		expect(removeTown(book, B)).toBe(book);
		expect(removeTown(book, undefined)).toBe(book);
	});

	it('lists displays by number, with who is connected and how it draws the board', () => {
		const book = renameTown(addTown(addTown(addTown({}, A), B), C), C, 'TV');
		const view = townsView(
			book,
			new Map([
				[C, true],
				[A, false]
			])
		);
		expect(view).toEqual({
			type: 'towns',
			towns: [
				{ id: A, n: 1, here: true },
				{ id: B, n: 2, here: false },
				{ id: C, n: 3, name: 'TV', here: true, shape: true }
			]
		});
	});

	it('takes an id from a key hash and checks ids in messages', () => {
		const hash = 'f'.repeat(64);
		expect(townId(hash)).toBe('f'.repeat(24));
		expect(parseTownId(townId(hash))).toBe('f'.repeat(24));
		expect(parseTownId('nope')).toBeUndefined();
		expect(parseTownId(7)).toBeUndefined();
	});
});
