import { describe, expect, it } from 'vitest';
import {
	actAtTable,
	changedTable,
	MAX_LOG,
	readTableAct,
	shownLine,
	type OpenTable,
	type TableAct
} from './acts.ts';
import { PIECE_COLOURS } from './piece-colours.ts';
import { MAX_PIECES, pileUnder, shownPiece, TABLE_SIZE, type ShownPiece } from './pieces.ts';

const RED = PIECE_COLOURS[0].colour;

/** A table people act at, one after another, as the room server holds it. */
function played() {
	let table: OpenTable = { seq: 0, pieces: new Map(), log: [] };
	let ids = 0;
	const act = (what: TableAct, by = 'Ana') => {
		const change = actAtTable(table, what, by, () => `id-${++ids}`, 1000);
		if (change) table = changedTable(table, change);
		return change;
	};
	const add = (words: string, more: Partial<Extract<TableAct, { do: 'add' }>> = {}): string =>
		act({ do: 'add', shape: 'card', words, colour: RED, count: 1, x: 50, y: 50, ...more })!.set[0]
			.id;
	return {
		act,
		add,
		get table() {
			return table;
		},
		shown: (id: string) => shownPiece(table.pieces.get(id)!),
		words: (id: string) => table.pieces.get(id)?.pile.map((sides) => sides.front.words)
	};
}

describe('the open table', () => {
	it('puts a piece down where it is let go, on top of the others', () => {
		const t = played();
		const [first, second] = [t.add('One'), t.add('Two')];
		t.act({ do: 'move', id: first, x: 20, y: 30 });
		expect(t.shown(first)).toMatchObject({ x: 20, y: 30 });
		expect(t.shown(first).z).toBeGreaterThan(t.shown(second).z);
	});

	it('never sends the side of a piece that is face down, or what is under the top one', () => {
		const t = played();
		const under = t.add('Secret');
		const top = t.add('Seen');
		t.act({ do: 'move', id: top, x: 50, y: 50, onto: under });
		expect(t.shown(under)).toMatchObject({ count: 2, face: { words: 'Seen' } });
		expect(JSON.stringify(t.shown(under))).not.toContain('Secret');
		t.act({ do: 'turn-over', id: under });
		const sent = JSON.stringify([t.shown(under), t.table.log.map(shownLine).at(-1)]);
		expect(sent).not.toMatch(/Secret|Seen/);
		expect(t.shown(under)).toMatchObject({ down: true, face: {} });
	});

	it('turns a pile over as a real one: its bottom is its top', () => {
		const t = played();
		const pile = t.add('One');
		t.act({ do: 'move', id: t.add('Two'), x: 50, y: 50, onto: pile });
		expect(t.words(pile)).toEqual(['One', 'Two']);
		t.act({ do: 'turn-over', id: pile });
		expect(t.words(pile)).toEqual(['Two', 'One']);
	});

	it('lays a piece the way the pile it joins lies', () => {
		const t = played();
		const pile = t.add('One');
		t.act({ do: 'turn-over', id: pile });
		t.act({ do: 'move', id: t.add('Two'), x: 50, y: 50, onto: pile });
		expect(t.shown(pile)).toMatchObject({ down: true, count: 2, face: {} });
	});

	it('takes the top one off a pile and puts it beside it, on the table', () => {
		const t = played();
		const pile = t.add('Clue', { count: 3, x: TABLE_SIZE.width });
		const one = t.act({ do: 'take', id: pile })!.set[1].id;
		expect(t.shown(pile).count).toBe(2);
		expect(t.shown(one)).toMatchObject({ count: 1, face: { words: 'Clue' } });
		expect(t.shown(one).x).toBeLessThan(TABLE_SIZE.width - 5);
		// The last one is the piece itself.
		expect(t.act({ do: 'take', id: one })).toBeUndefined();
	});

	it('piles only pieces of one shape, and never a board', () => {
		const t = played();
		const card = t.add('Card');
		const token = t.add('Token', { shape: 'token' });
		t.act({ do: 'move', id: token, x: 50, y: 50, onto: card });
		expect(t.table.pieces.size).toBe(2);
		const board = t.add('Board', { shape: 'board', count: 5 });
		expect(t.shown(board).count).toBe(1);
	});

	it('holds a locked piece where it is until it is unlocked', () => {
		const t = played();
		const id = t.add('Map', { shape: 'board' });
		t.act({ do: 'lock', id, on: true });
		expect(t.act({ do: 'move', id, x: 1, y: 1 })).toBeUndefined();
		expect(t.act({ do: 'remove', id })).toBeUndefined();
		t.act({ do: 'lock', id, on: false });
		expect(t.act({ do: 'move', id, x: 1, y: 1 })).toBeDefined();
	});

	it('undoes what anyone did last, back to an empty table', () => {
		const t = played();
		const pile = t.add('One');
		const other = t.add('Two', { x: 10 });
		const before = t.table.pieces;
		t.act({ do: 'move', id: other, x: 50, y: 50, onto: pile }, 'Ben');
		t.act({ do: 'take', id: pile });
		t.act({ do: 'turn-over', id: pile });
		for (let i = 0; i < 3; i++) t.act({ do: 'undo' });
		expect(new Map(t.table.pieces)).toEqual(new Map(before));
		t.act({ do: 'undo' });
		t.act({ do: 'undo' });
		expect(t.table.pieces.size).toBe(0);
		expect(t.act({ do: 'undo' })).toBeUndefined();
	});

	it('counts every change and keeps the last lines of the log', () => {
		const t = played();
		const id = t.add('One');
		for (let i = 0; i < MAX_LOG + 5; i++) t.act({ do: 'rotate', id });
		expect(t.table.seq).toBe(MAX_LOG + 6);
		expect(t.table.log).toHaveLength(MAX_LOG);
		expect(t.shown(id).turn).toBe((MAX_LOG + 5) % 4);
		expect(shownLine(t.table.log[0])).toEqual({
			id: expect.any(String),
			by: 'Ana',
			at: 1000,
			did: 'rotate',
			shape: 'card',
			words: 'One'
		});
	});

	it('takes no more pieces once the table is full', () => {
		const t = played();
		for (let i = 0; i < MAX_PIECES; i++) t.add('');
		const more = {
			do: 'add',
			shape: 'card',
			words: '',
			colour: RED,
			count: 1,
			x: 0,
			y: 0
		} as const;
		expect(t.act(more)).toBeUndefined();
	});

	it('reads only acts it knows, and keeps every place on the table', () => {
		expect(readTableAct({ do: 'move', id: 'a', x: 999, y: -4 })).toEqual({
			do: 'move',
			id: 'a',
			x: TABLE_SIZE.width,
			y: 0
		});
		const add = { do: 'add', shape: 'card', words: ' Clue ', colour: RED, count: 2, x: 1, y: 1 };
		expect(readTableAct(add)).toMatchObject({ words: 'Clue' });
		for (const bad of [
			null,
			{ do: 'explode', id: 'a' },
			{ do: 'move', id: 'a', x: 'here', y: 1 },
			{ do: 'move', id: 'a'.repeat(99), x: 1, y: 1 },
			{ do: 'lock', id: 'a' },
			{ ...add, count: 1000 },
			{ ...add, colour: 'url(evil)' },
			{ ...add, shape: 'dragon' },
			{ ...add, words: 'x'.repeat(200) }
		])
			expect(readTableAct(bad)).toBeUndefined();
	});

	it('finds the pile a dropped piece lands on', () => {
		const piece = (id: string, x: number, z: number, more = {}): ShownPiece => ({
			id,
			shape: 'card',
			x,
			y: 50,
			z,
			turn: 0,
			count: 1,
			face: {},
			...more
		});
		const held = piece('held', 0, 9);
		const others = [
			held,
			piece('low', 50, 1),
			piece('high', 51, 2),
			piece('token', 50, 3, { shape: 'token' })
		];
		expect(pileUnder(held, { x: 50, y: 52 }, others)?.id).toBe('high');
		expect(pileUnder(held, { x: 70, y: 50 }, others)).toBeUndefined();
	});
});
