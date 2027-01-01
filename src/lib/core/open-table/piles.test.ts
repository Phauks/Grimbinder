import { describe, expect, it } from 'vitest';
import { changedTable, readTableAct, shownLine, type OpenTable, type TableAct } from './acts.ts';
import { readLoadedTable } from './loaded.ts';
import { PIECE_COLOURS } from './piece-colours.ts';
import type { PileUse } from './pile-use.ts';
import { insideOf, TABLE_SIZE, type Piece } from './pieces.ts';
import { actAtTable } from './play.ts';

const back = (colour: string) => ({ colour });
/** A pile of these, the last on top. */
const pile = (id: string, words: string[], more: Partial<Piece> = {}): Piece => ({
	...{ id, shape: 'card', x: 50, y: 50, z: 1, turn: 0 },
	pile: words.map((word) => ({ front: { words: word }, back: back(PIECE_COLOURS[0].colour) })),
	...more
});
const DRAW: Partial<Piece> = { down: true, use: { as: 'draw' } };

function played(...pieces: Piece[]) {
	let table: OpenTable = {
		seq: 0,
		size: TABLE_SIZE,
		pieces: new Map(pieces.map((piece) => [piece.id, piece])),
		log: []
	};
	let ids = 0;
	return {
		act(what: TableAct, member = 'Ana') {
			const change = actAtTable(table, what, {
				...{ member, name: member, people: ['Ana', 'Ben'], now: 1000 },
				id: () => `id-${++ids}`,
				random: () => 0
			});
			if (change) table = changedTable(table, change);
			return change;
		},
		get: (id: string) => table.pieces.get(id),
		words: (id: string) => table.pieces.get(id)?.pile.map(({ front }) => front.words),
		/** The pile for this, and what is in it. */
		of: (as: PileUse['as']) => [...table.pieces.values()].filter((p) => p.use?.as === as),
		hand: (who: string) =>
			[...table.pieces.values()].filter((p) => p.holder === who).map((p) => p.pile[0].front.words),
		line: () => shownLine(table.log.at(-1)!),
		get size() {
			return table.pieces.size;
		}
	};
}
const wordsOf = (piece: Piece | undefined) => piece?.pile.map(({ front }) => front.words);

describe('the draw, discard and removed piles', () => {
	it('puts the first discard beside the deck, which is the draw pile from then on', () => {
		const t = played(
			pile('deck', ['One', 'Two'], { down: true }),
			pile('card', ['Three'], { x: 0, y: 0, holder: 'Ana' })
		);
		t.act({ do: 'send', id: 'card', to: 'discard' });
		const [discard] = t.of('discard');
		expect(wordsOf(discard)).toEqual(['Three']);
		expect(discard.down).toBeUndefined();
		expect(discard).toMatchObject({ x: 62, y: 50 });
		expect(t.get('deck')?.use).toEqual({ as: 'draw' });
		expect(t.line()).toMatchObject({ did: 'discard', words: 'Three' });
		// The next goes on the same one, and a removed card lies beyond it.
		t.act({ do: 'take', id: 'deck', to: 'discard' });
		expect(wordsOf(t.of('discard')[0])).toEqual(['Three', 'Two']);
		t.act({ do: 'take', id: 'deck', to: 'removed' });
		expect(t.of('removed')[0]).toMatchObject({ x: 74, y: 50 });
		// One undo takes back the card and the pile it made.
		t.act({ do: 'undo' });
		expect(t.of('removed')).toEqual([]);
		expect(t.words('deck')).toEqual(['One']);
	});

	it('keeps the place of a draw pile that has run out, and shuffles in only the discards', () => {
		const t = played(
			pile('draw', ['One'], DRAW),
			pile('discard', ['Two', 'Three'], { x: 61, use: { as: 'discard' } }),
			pile('gone', ['Never'], { x: 72, use: { as: 'removed' } })
		);
		t.act({ do: 'take', id: 'draw', to: 'hand' });
		expect(t.words('draw')).toEqual([]);
		expect(t.act({ do: 'take', id: 'draw', to: 'hand' })).toBeUndefined();
		t.act({ do: 'shuffle-in', id: 'discard' });
		expect(t.words('draw')?.toSorted()).toEqual(['Three', 'Two']);
		expect(t.words('discard')).toEqual([]);
		expect(t.words('gone')).toEqual(['Never']);
		expect(t.line()).toMatchObject({ did: 'shuffle-in', as: 'draw' });
		// By hand it does come out again.
		t.act({ do: 'take', id: 'gone', to: 'draw-bottom' });
		expect(t.words('draw')?.[0]).toBe('Never');
	});

	it('draws on from the discards when a pile that refills has too few', () => {
		const t = played(
			pile('draw', ['Last'], { down: true, use: { as: 'draw', refill: true } }),
			pile('discard', ['Two', 'Three'], { x: 61, use: { as: 'discard' } })
		);
		t.act({ do: 'deal', id: 'draw' });
		expect(t.hand('Ana')).toEqual(['Last']);
		expect(t.hand('Ben')).toHaveLength(1);
		expect(t.words('draw')).toHaveLength(1);
		expect(t.words('discard')).toEqual([]);
		expect(t.line()).toMatchObject({ did: 'deal', refilled: true });
		t.act({ do: 'undo' });
		expect(t.words('draw')).toEqual(['Last']);
		expect(t.words('discard')).toEqual(['Two', 'Three']);
	});

	it("says nothing of a hidden order, and takes the card someone chose, not a place's", () => {
		const t = played(pile('draw', ['Strike', 'Bash', 'Strike', 'Defend'], DRAW));
		const seen = () => insideOf(t.get('draw')!);
		expect(seen().map(({ face, alike }) => [face.words, alike])).toEqual([
			['Bash', undefined],
			['Defend', undefined],
			['Strike', 2]
		]);
		// The same cards in another order look the same.
		const other = pile('draw', ['Defend', 'Strike', 'Strike', 'Bash'], DRAW);
		expect(insideOf(other)).toEqual(seen());
		t.act({ do: 'pick', id: 'draw', at: 0, rev: 0, to: 'hand' });
		expect(t.hand('Ana')).toEqual(['Bash']);
		expect(t.line().words).toBeUndefined();
		// With the order shown, places count, and everyone was told.
		t.act({ do: 'look', id: 'draw', order: true });
		expect(t.line()).toMatchObject({ did: 'look-order', as: 'draw' });
		const { rev } = t.get('draw')!;
		t.act({ do: 'pick', id: 'draw', at: 0, rev: rev!, order: true, to: 'draw-top' });
		expect(t.words('draw')).toEqual(['Strike', 'Defend', 'Strike']);
	});

	it('hides the order of any deck that lies face down, such as one from a file', () => {
		const deck = pile('deck', ['B', 'A'], { down: true });
		expect(insideOf(deck).map(({ face }) => face.words)).toEqual(['A', 'B']);
		expect(insideOf({ ...deck, down: undefined }).map(({ id }) => id)).toEqual(['1', '0']);
	});

	it("never says in the log which card went back into a draw pile, or that it was the pile's top", () => {
		const t = played(
			pile('draw', ['One', 'Two'], DRAW),
			pile('card', ['Secret'], { holder: 'Ana' })
		);
		t.act({ do: 'send', id: 'card', to: 'draw-bottom' });
		expect(t.words('draw')).toEqual(['Secret', 'One', 'Two']);
		const sent = [t.line()];
		t.act({ do: 'undo' });
		t.act({ do: 'play', id: 'card', x: 50, y: 50, onto: 'draw' });
		expect(t.words('draw')).toEqual(['One', 'Two', 'Secret']);
		expect(JSON.stringify([...sent, t.line()])).not.toContain('Secret');
	});

	it('lets only who may look see inside or pick', () => {
		const own: PileUse = { as: 'draw', whose: 'Ben', own: true };
		const t = played(pile('draw', ['One', 'Two'], { down: true, use: own }));
		const pick: TableAct = { do: 'pick', id: 'draw', at: 0, rev: 0, to: 'hand' };
		expect(t.act({ do: 'look', id: 'draw' })).toBeUndefined();
		expect(t.act(pick)).toBeUndefined();
		expect(t.act({ do: 'look', id: 'draw' }, 'Ben')).toBeDefined();
		t.act({ do: 'use', id: 'draw', use: { as: 'draw', looking: 'count' } });
		expect(t.act({ do: 'look', id: 'draw', order: true }, 'Ben')).toBeUndefined();
		expect(t.act({ do: 'use', id: 'draw', use: { as: 'draw', whose: 'Zed' } })).toBeUndefined();
	});

	it("gives each player's deck its own discard pile", () => {
		const t = played(
			pile('ana', ['A1', 'A2'], { down: true, use: { as: 'draw', whose: 'Ana' } }),
			pile('ben', ['B1', 'B2'], { x: 100, down: true, use: { as: 'draw', whose: 'Ben' } })
		);
		for (const who of ['Ana', 'Ben']) {
			t.act({ do: 'take', id: who.toLowerCase(), to: 'hand' }, who);
			const held = who === 'Ana' ? 'id-1' : 'id-5';
			expect(t.get(held)?.holder).toBe(who);
			t.act({ do: 'send', id: held, to: 'discard' }, who);
		}
		expect(t.of('discard').map((p) => [p.use?.whose, wordsOf(p)])).toEqual([
			['Ana', ['A2']],
			['Ben', ['B2']]
		]);
	});

	it('goes by the back of a card when there are two decks', () => {
		const red = { front: { words: 'Red' }, back: back(PIECE_COLOURS[1].colour) };
		const t = played(
			pile('black', ['One', 'Two'], DRAW),
			{ ...pile('red', [], DRAW), x: 120, pile: [red, red] },
			{ ...pile('card', []), x: 0, y: 0, holder: 'Ana', pile: [red] }
		);
		t.act({ do: 'send', id: 'card', to: 'discard' });
		expect(t.of('discard')[0].x).toBe(132);
	});

	it('moves what is in it when it is dropped on another, and stays itself', () => {
		const t = played(
			pile('draw', ['One'], DRAW),
			pile('discard', ['Two', 'Three'], { x: 61, use: { as: 'discard' } })
		);
		t.act({ do: 'move', id: 'discard', x: 50, y: 50, onto: 'draw' });
		expect(t.words('draw')).toEqual(['One', 'Three', 'Two']);
		expect(t.get('discard')).toMatchObject({ x: 61, pile: [] });
		// An empty place only moves, and is gone once it is for nothing.
		t.act({ do: 'move', id: 'discard', x: 50, y: 50, onto: 'draw' });
		expect(t.get('discard')).toMatchObject({ x: 50, pile: [] });
		t.act({ do: 'use', id: 'discard' });
		expect(t.get('discard')).toBeUndefined();
	});

	it('a new deck of playing cards is a draw pile', () => {
		const t = played();
		t.act({ do: 'add-deck', x: 50, y: 50 });
		expect(t.of('draw')).toHaveLength(1);
	});
});

describe('a pile use from a device or a file', () => {
	it('keeps only what such a pile may have', () => {
		const use = { as: 'discard', looking: 'order', own: true, refill: true, extra: 1 };
		expect(readTableAct({ do: 'use', id: 'a', use })).toEqual({
			do: 'use',
			id: 'a',
			use: { as: 'discard' }
		});
		expect(readTableAct({ do: 'use', id: 'a', use: { as: 'other' } })).toBeUndefined();
		expect(readTableAct({ do: 'send', id: 'a', to: 'hand' })).toBeUndefined();
	});

	it('reads an empty place, which belongs to nobody in the room', () => {
		const use = { as: 'draw', whose: 'Ana', own: true, refill: true };
		const piece = { shape: 'card', x: 1, y: 2, down: true, pile: [] };
		const pieces = [{ ...piece, use }, piece, { ...piece, shape: 'board', use }];
		const read = readLoadedTable({ name: '', size: TABLE_SIZE, pieces }, () => 'new');
		expect(read?.pieces).toEqual([expect.objectContaining({ use: { as: 'draw', refill: true } })]);
	});
});
