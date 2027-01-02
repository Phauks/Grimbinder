import { describe, expect, it } from 'vitest';
import { readLoadedTable } from './loaded.ts';
import { TABLE_SIZE } from './pieces.ts';
import { readSavedTable, savedTableText } from './table-file.ts';
import { isSavedTable } from './table-kind.ts';

const LINK = 'https://example.org/cards.png';
const face = (at: number) => ({
	words: `Card ${at}`,
	picture: { file: LINK, square: { columns: 10, rows: 7, at } }
});
const deck = {
	shape: 'card',
	x: 20,
	y: 50,
	turn: 0,
	down: true,
	size: { width: 10 },
	pile: [
		{ front: face(0), back: {} },
		{ front: face(69), back: {} }
	]
};
const file = (more: object = {}) => ({
	kind: 'table',
	format: 1,
	id: 'main-street',
	name: 'Main Street',
	size: TABLE_SIZE,
	pieces: [deck],
	...more
});
const problem = (raw: unknown) => {
	const read = readSavedTable(raw);
	return read.ok ? undefined : read.problem;
};

describe('a table in a file', () => {
	it('reads back as it was written', () => {
		const read = readSavedTable(file({ author: 'Sam', about: 'A town.', imported: true }));
		if (!read.ok) throw new Error(read.problem);
		expect(read.table.pieces).toEqual([deck]);
		expect(readSavedTable(JSON.parse(savedTableText(read.table)))).toEqual(read);
	});

	it('keeps nothing a table may not have', () => {
		const read = readSavedTable(
			file({
				script: 'print()',
				pieces: [{ ...deck, id: 'p1', z: 4, rev: 2, holder: 'someone', script: 'print()' }]
			})
		);
		expect(read).toMatchObject({ ok: true });
		expect(read.ok && read.table).toEqual(file());
	});

	it('keeps its rulebooks and its places, without who sat there', () => {
		const book = { name: 'Rules', link: 'https://example.org/rules.pdf', page: 3 };
		const middle = { x: 80, y: 50 };
		const read = readSavedTable(
			file({
				books: [{ ...book, id: 'b1' }, { link: 'http://example.org/other.pdf' }],
				seating: { middle, places: [{ x: 10, y: 50, who: 'ann' }] }
			})
		);
		expect(read.ok && read.table.books).toEqual([book]);
		expect(read.ok && read.table.seating).toEqual({ middle, places: [{ x: 10, y: 50 }] });
	});

	it('keeps how many it is for, when that makes sense', () => {
		const players = (raw: unknown) => {
			const read = readSavedTable(file({ players: raw }));
			return read.ok && read.table.players;
		};
		expect(players({ min: 2, max: 5 })).toEqual({ min: 2, max: 5 });
		expect(players({ min: 5, max: 2 })).toBeUndefined();
		expect(players({ min: 0, max: 200 })).toBeUndefined();
	});

	it('shows only pictures at https links', () => {
		const at = (link: string) => {
			const pile = [{ front: { picture: { file: link } }, back: {} }];
			const read = readSavedTable(file({ pieces: [{ ...deck, pile }] }));
			return read.ok && read.table.pieces[0].pile[0].front.picture?.file;
		};
		expect(at(LINK)).toBe(LINK);
		for (const link of ['http://example.org/a.png', 'javascript:alert(1)', 'a'.repeat(64), ''])
			expect(at(link), link).toBeUndefined();
	});

	it('says what is wrong with another file', () => {
		expect(problem({})).toBe('not-table');
		expect(problem(file({ format: 2 }))).toBe('other-format');
		expect(problem(file({ id: 'Main Street' }))).toBe('no-id');
		expect(problem(file({ name: ' ' }))).toBe('no-name');
		expect(problem(file({ pieces: [] }))).toBe('no-pieces');
		expect(problem(file({ size: { width: 1, height: 1 } }))).toBe('no-pieces');
		expect(readSavedTable(file(), 9_000_000)).toEqual({ ok: false, problem: 'too-large' });
		expect(isSavedTable(file({ format: 2 }))).toBe(true);
	});

	it('is not a table a room takes, whose pictures are in it', () => {
		const room = readLoadedTable(
			file(),
			() => 'p1',
			() => 0
		);
		expect(room?.pieces[0].size).toBeUndefined();
		expect(room?.pieces[0].pile[0].front).toEqual({ words: 'Card 0' });
	});
});
