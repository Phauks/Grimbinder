import { describe, expect, it } from 'vitest';
import {
	changedTable,
	MAX_LOG,
	readTableAct,
	shownLine,
	type OpenTable,
	type TableAct
} from './acts.ts';
import { PIECE_COLOURS } from './piece-colours.ts';
import { actAtTable } from './play.ts';
import {
	handOf,
	insideOf,
	MAX_FACES,
	MAX_PIECES,
	pileUnder,
	shownPiece,
	TABLE_SIZE,
	type Piece,
	type ShownPiece
} from './pieces.ts';

const RED = PIECE_COLOURS[0].colour;
const CARD_SIDES = { front: {}, back: {} };

/** A table people act at, one after another, as the room server holds it. */
function played() {
	let table: OpenTable = { seq: 0, size: TABLE_SIZE, pieces: new Map(), log: [] };
	let ids = 0;
	/** Something had no room. */
	let full = false;
	const act = (what: TableAct, name = 'Ana') => {
		const change = actAtTable(table, what, {
			member: name,
			name,
			people: ['Ana', 'Ben', 'Cleo'],
			id: () => `id-${++ids}`,
			now: 1000,
			// The first of what is left each time, so chance is the same on every run.
			random: () => 0
		});
		if (change === 'full') full = true;
		if (!change || change === 'full') return undefined;
		table = changedTable(table, change);
		return change;
	};
	const add = (words: string, more: Partial<Extract<TableAct, { do: 'add' }>> = {}): string =>
		act({ do: 'add', shape: 'card', words, colour: RED, count: 1, x: 50, y: 50, ...more })!.set[0]
			.id;
	return {
		act,
		add,
		/** Lays a piece there as a file would. */
		put(piece: Piece) {
			table = { ...table, pieces: new Map([...table.pieces, [piece.id, piece]]) };
		},
		get table() {
			return table;
		},
		get full() {
			return full;
		},
		shown: (id: string) => shownPiece(table.pieces.get(id)!),
		hand: (who: string) => handOf(table.pieces.values(), who).map(({ face }) => face.words),
		/** Everything a device that isn't `who`'s is sent of the table. */
		sentToOthers: () =>
			JSON.stringify([
				[...table.pieces.values()].filter((p) => p.holder === undefined).map(shownPiece),
				table.log.map(shownLine)
			]),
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
		const one = t.act({ do: 'take', id: pile, to: 'table' })!.set[1].id;
		expect(t.shown(pile).count).toBe(2);
		expect(t.shown(one)).toMatchObject({ count: 1, face: { words: 'Clue' } });
		expect(t.shown(one).x).toBeLessThan(TABLE_SIZE.width - 5);
		// The last one is the piece itself.
		expect(t.act({ do: 'take', id: one, to: 'table' })).toBeUndefined();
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
		t.act({ do: 'take', id: pile, to: 'table' });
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
		expect(t.full).toBe(true);
	});

	it('joins no pieces that together are more than a room can keep as one', () => {
		const t = played();
		const many = (id: string, x: number): Piece => ({
			id,
			shape: 'bag',
			x,
			y: 50,
			z: 1,
			turn: 0,
			pile: [{ front: {}, back: {} }],
			inside: [{ shape: 'card', pile: Array.from({ length: MAX_FACES / 2 - 2 }, () => CARD_SIDES) }]
		});
		t.put(many('bag', 50));
		const [a, b] = [t.add('One', { x: 10 }), t.add('Two', { x: 20 })];
		for (const id of [a, b]) t.act({ do: 'move', id, x: 50, y: 50, onto: 'bag' });
		expect(t.table.pieces.get('bag')!.inside).toHaveLength(2);
		// The second had no room in it, so it lies there instead.
		expect(t.table.pieces.get(b)).toMatchObject({ x: 50, y: 50 });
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

/** A pile of cards with these words, the first on top, face down. */
function deckOf(t: ReturnType<typeof played>, words: readonly string[]): string {
	const [pile, ...rest] = words.map((word) => t.add(word));
	for (const id of rest) t.act({ do: 'move', id, x: 50, y: 50, onto: pile });
	// Turned over, so the first of them is on top.
	t.act({ do: 'turn-over', id: pile });
	return pile;
}

describe('decks, bags and hands', () => {
	it('deals one each off the top, which only its owner can read', () => {
		const t = played();
		const deck = deckOf(t, ['Ace', 'King', 'Queen', 'Jack']);
		t.act({ do: 'deal', id: deck });
		// Turned over, the first card put down is on top.
		expect([t.hand('Ana'), t.hand('Ben'), t.hand('Cleo')]).toEqual([['Ace'], ['King'], ['Queen']]);
		expect(t.shown(deck).count).toBe(1);
		const dealt = t.table.log.at(-1)!;
		expect(shownLine(dealt)).toMatchObject({ did: 'deal', count: 3 });
		const [last] = t.table.pieces.values();
		expect(JSON.stringify(shownPiece(last))).not.toMatch(/Ace|King|Queen|Jack/);
	});

	it('deals as many as its maker says, once, and then one each', () => {
		const t = played();
		const deck = deckOf(t, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);
		const pieces = t.table.pieces as Map<string, Piece>;
		pieces.set(deck, { ...pieces.get(deck)!, deal: 2 });
		expect(t.shown(deck).deal).toBe(2);
		t.act({ do: 'deal', id: deck });
		expect([t.hand('Ana'), t.hand('Ben')]).toEqual([
			['A', 'D'],
			['B', 'E']
		]);
		expect(t.shown(deck)).toMatchObject({ count: 4 });
		t.act({ do: 'deal', id: deck });
		expect(t.hand('Cleo')).toEqual(['C', 'F', 'I']);
		t.act({ do: 'undo' });
		t.act({ do: 'undo' }, 'Ben');
		expect(t.hand('Ana')).toEqual([]);
		expect(t.shown(deck)).toMatchObject({ count: 10, deal: 2 });
	});

	it('deals a small deck as far as it goes, and undoes it', () => {
		const t = played();
		const deck = deckOf(t, ['Ace', 'King']);
		t.act({ do: 'deal', id: deck });
		expect(t.table.pieces.has(deck)).toBe(false);
		expect(t.hand('Cleo')).toEqual([]);
		t.act({ do: 'undo' });
		expect(t.words(deck)).toEqual(['King', 'Ace']);
		expect(t.hand('Ana')).toEqual([]);
	});

	it('plays a card from a hand under another id, face up or down', () => {
		const t = played();
		const deck = deckOf(t, ['Ace', 'King']);
		const held = t.act({ do: 'take', id: deck, to: 'hand' })!.set[1];
		expect(t.hand('Ana')).toEqual(['Ace']);
		// Nobody else can play it, or do anything else with it.
		expect(t.act({ do: 'play', id: held.id, x: 1, y: 1 }, 'Ben')).toBeUndefined();
		for (const what of ['turn-over', 'look', 'remove', 'shuffle'] as const)
			expect(t.act({ do: what, id: held.id }, 'Ben')).toBeUndefined();
		const [down] = t.act({ do: 'play', id: held.id, x: 9, y: 9, down: true })!.set;
		expect(down.id).not.toBe(held.id);
		expect(t.shown(down.id)).toMatchObject({ x: 9, y: 9, down: true, face: {} });
		expect(shownLine(t.table.log.at(-1)!)).not.toHaveProperty('words');
		t.act({ do: 'undo' });
		const [up] = t.act({ do: 'play', id: held.id, x: 9, y: 9 })!.set;
		expect(t.shown(up.id).face.words).toBe('Ace');
	});

	it('lets one person look inside and take the one they want, while it is as they saw it', () => {
		const t = played();
		const deck = deckOf(t, ['Ace', 'King', 'Queen']);
		t.act({ do: 'look', id: deck });
		expect(shownLine(t.table.log.at(-1)!)).toMatchObject({ did: 'look', count: 3 });
		const seen = () => t.table.pieces.get(deck)!;
		expect(insideOf(seen()).map(({ face }) => face.words)).toEqual(['Ace', 'King', 'Queen']);
		const king = insideOf(seen())[1];
		const rev = seen().rev!;
		t.act({ do: 'pick', id: deck, at: Number(king.id), rev, to: 'hand' });
		expect(t.hand('Ana')).toEqual(['King']);
		// Out of date now, so it can't take another by its old place.
		expect(t.act({ do: 'pick', id: deck, at: 0, rev, to: 'hand' })).toBeUndefined();
		expect(shownLine(t.table.log.at(-1)!)).not.toHaveProperty('words');
	});

	it('never takes back a look, only what was done before it', () => {
		const t = played();
		const card = t.add('Clue');
		t.act({ do: 'rotate', id: card });
		t.act({ do: 'look', id: card });
		t.act({ do: 'undo' });
		expect(t.shown(card).turn).toBe(0);
		expect(t.table.log.map(({ did }) => did)).toEqual(['add', 'look']);
	});

	it('shuffles a deck, and Undo puts it back in order', () => {
		const t = played();
		const deck = deckOf(t, ['One', 'Two', 'Three', 'Four']);
		const order = t.words(deck);
		t.act({ do: 'shuffle', id: deck });
		expect(t.words(deck)).not.toEqual(order);
		expect(t.words(deck)!.toSorted()).toEqual(order!.toSorted());
		t.act({ do: 'undo' });
		expect(t.words(deck)).toEqual(order);
	});

	it('takes pieces of any kind into a bag, and out again unseen', () => {
		const t = played();
		const bag = t.add('Roles', { shape: 'bag' });
		for (const words of ['Wolf', 'Seer'])
			t.act({ do: 'move', id: t.add(words, { shape: 'token' }), x: 50, y: 50, onto: bag });
		expect(t.shown(bag)).toMatchObject({ count: 2, face: { words: 'Roles' } });
		expect(JSON.stringify(t.shown(bag))).not.toMatch(/Wolf|Seer/);
		expect(insideOf(t.table.pieces.get(bag)!).map(({ face }) => face.words)).toEqual([
			'Wolf',
			'Seer'
		]);
		t.act({ do: 'deal', id: bag }, 'Ben');
		expect([...t.hand('Ana'), ...t.hand('Ben')].toSorted()).toEqual(['Seer', 'Wolf']);
		expect(t.shown(bag).count).toBe(0);
		expect(t.act({ do: 'take', id: bag, to: 'table' })).toBeUndefined();
		// A bag never goes in a bag, or in a hand.
		const other = t.add('Other', { shape: 'bag' });
		t.act({ do: 'move', id: other, x: 50, y: 50, onto: bag });
		expect(t.shown(bag).count).toBe(0);
	});

	it('says nothing of what was drawn from a bag into a hand', () => {
		const t = played();
		const bag = t.add('', { shape: 'bag' });
		t.act({ do: 'move', id: t.add('Wolf', { shape: 'token' }), x: 50, y: 50, onto: bag });
		t.act({ do: 'take', id: bag, to: 'hand' }, 'Ben');
		expect(t.hand('Ben')).toEqual(['Wolf']);
		expect(shownLine(t.table.log.at(-1)!)).toEqual({
			id: expect.any(String),
			by: 'Ben',
			at: 1000,
			did: 'draw',
			shape: 'token'
		});
	});

	it('collects every hand face down, cards apart from tokens', () => {
		const t = played();
		t.act({ do: 'deal', id: deckOf(t, ['Ace', 'King', 'Queen']) });
		t.act({ do: 'take', id: t.add('Coin', { shape: 'token' }), to: 'hand' }, 'Ben');
		expect(t.act({ do: 'collect', x: 40, y: 40 })!.set).toHaveLength(2);
		const piles = [...t.table.pieces.values()];
		expect(piles.map(({ shape, down, pile }) => [shape, down, pile.length])).toEqual([
			['card', true, 3],
			['token', true, 1]
		]);
		expect(t.act({ do: 'collect', x: 40, y: 40 })).toBeUndefined();
	});

	it('puts out a deck of 52 different cards, face down', () => {
		const t = played();
		const [deck] = t.act({ do: 'add-deck', x: 50, y: 50 })!.set;
		expect(new Set(t.words(deck.id)).size).toBe(52);
		expect(t.sentToOthers()).not.toMatch(/[♠♥♣♦]/);
	});
});
