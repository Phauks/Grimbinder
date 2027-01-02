import { describe, expect, it } from 'vitest';
import { changedTable, mayRead, shownLine, type OpenTable, type TableAct } from './acts.ts';
import {
	clearOf,
	isIn,
	keptFrom,
	readHiddenAreas,
	seersWith,
	stretched,
	type HiddenArea
} from './hidden-areas.ts';
import { PIECE_COLOURS } from './piece-colours.ts';
import { shownPiece, TABLE_SIZE } from './pieces.ts';
import { seenTable, toldAreas, toldHands } from './told.ts';
import { actAtTable } from './play.ts';
import type { Known } from './known.ts';
import type { Seating } from './places.ts';

const [RED, ORANGE] = PIECE_COLOURS.map(({ colour }) => colour);
const SEATING: Seating = {
	middle: { x: 80, y: 50 },
	places: [
		{ x: 20, y: 90, who: 'Ana' },
		{ x: 140, y: 90, who: 'Ben' }
	]
};
const SHAPE = { id: 'anas', x: 20, y: 80, width: 40, height: 30 };
/** Behind Ana's screen, at the near left of the table. */
const ANAS: HiddenArea = {
	...SHAPE,
	seers: { places: [0] }
};

/** A table with `hidden` on it, where these people act one after another. */
function played(
	hidden: readonly HiddenArea[] = [ANAS],
	here = ['Ana', 'Ben', 'Cleo'],
	handsKnown?: Known
) {
	let table: OpenTable = {
		...{ seq: 0, size: TABLE_SIZE, pieces: new Map(), log: [] },
		...{ seating: SEATING, hidden, ...(handsKnown ? { handsKnown } : {}) }
	};
	let ids = 0;
	const act = (name: string, what: TableAct) => {
		const change = actAtTable(table, what, {
			...{ member: name, name, people: here, now: 1000 },
			...{ id: () => `id-${++ids}`, random: () => 0 }
		});
		if (change) table = changedTable(table, change);
		return change;
	};
	return {
		act,
		/** Puts a card face up at this place, and says its id. */
		card: (name: string, words: string, x: number, y: number) =>
			act(name, { do: 'add', shape: 'card', words, colour: RED, count: 1, x, y })!.set[0].id,
		sees: (name: string) => {
			const kept = keptFrom(table, name);
			return [...table.pieces.values()]
				.filter((piece) => piece.holder === undefined && !kept(piece))
				.map((piece) => shownPiece(piece).face.words);
		},
		/** What they are told of Ana's area, and of her hand. */
		told: (name: string) => ({
			area: toldAreas(table, name, table.pieces.values()).anas,
			hand: toldHands(table.pieces.values(), table.handsKnown).Ana
		}),
		/** What was done, as far as they may read it. */
		reads: (name: string) => table.log.filter((line) => mayRead(line, name)).map(({ did }) => did),
		last: () => shownLine(table.log.at(-1)!),
		get table() {
			return table;
		}
	};
}

describe('a hidden area', () => {
	it('is where it lies, turned as it is', () => {
		const long = { ...ANAS, x: 50, y: 50, width: 40, height: 10, angle: 45 };
		expect(isIn({ x: 62, y: 62 }, long)).toBe(true);
		expect(isIn({ x: 62, y: 38 }, long)).toBe(false);
		expect(isIn({ x: 62, y: 38 }, { ...long, angle: 135 })).toBe(true);
	});

	it('has a new piece put beside it, by who does not see in', () => {
		const clear = clearOf({ x: 20, y: 80 }, [ANAS], TABLE_SIZE);
		expect(isIn(clear, ANAS)).toBe(false);
		expect(clear.x).toBeGreaterThanOrEqual(0);
		expect(clearOf({ x: 90, y: 30 }, [ANAS], TABLE_SIZE)).toEqual({ x: 90, y: 30 });
		// With nowhere else to go, it is put where it was meant to.
		const all = { ...ANAS, x: 80, y: 50, width: 400, height: 400 };
		expect(clearOf({ x: 20, y: 80 }, [all], TABLE_SIZE)).toEqual({ x: 20, y: 80 });
	});

	it('is stretched from a corner, the one across from it staying put', () => {
		const wide = stretched(ANAS, [1, -1], { x: 50, y: 55 });
		expect(wide).toMatchObject({ x: 25, y: 75, width: 50, height: 40 });
		// Turned a quarter, its left is at the top.
		const turned = stretched({ ...ANAS, angle: 90 }, [-1, 1], { x: 0, y: 50 });
		expect(turned.width).toBeCloseTo(50);
		expect(turned.height).toBeCloseTo(35);
		expect([turned.x, turned.y].map(Math.round)).toEqual([18, 75]);
		expect(stretched(ANAS, [1, 1], { x: -90, y: -90 }).width).toBe(4);
	});

	it('is opened to one more, or closed to one, and stays as it is for everyone else', () => {
		const people = ['Ana', 'Ben', 'Cleo'];
		const change = (area: HiddenArea, member: string, sees: boolean) =>
			seersWith(area, { member, sees }, people, SEATING).toSorted();
		expect(change(ANAS, 'Cleo', true)).toEqual(['Ana', 'Cleo']);
		expect(change(ANAS, 'Ana', false)).toEqual([]);
		// Someone away who sees in still does.
		expect(change({ ...ANAS, seers: { people: ['Away'] } }, 'Ben', true)).toEqual(['Away', 'Ben']);
		const allButAna = { ...ANAS, seers: { places: [0], but: true as const } };
		expect(change(allButAna, 'Ben', false)).toEqual(['Cleo']);
	});

	it('tells someone who is not at the table what each level says, and no more', () => {
		const notBens: HiddenArea = {
			...{ id: 'notBens', x: 120, y: 20, width: 30, height: 30 },
			seers: { places: [1], but: true }
		};
		const at = played([{ ...ANAS, known: 'count' }, notBens]);
		at.card('Ana', 'In sight', 80, 50);
		at.card('Ana', 'Secret', 20, 80);
		at.card('Ana', 'Kept from Ben', 120, 20);
		at.act('Ana', { do: 'take', id: at.card('Ana', 'Held', 60, 50), to: 'hand' });
		const { pieces, hands, areas } = seenTable(at.table);
		expect(pieces.map(({ face }) => face.words)).toEqual(['In sight']);
		expect(areas).toEqual({ anas: { count: 1 } });
		expect(hands.Ana).toMatchObject({ count: 1 });
		expect(JSON.stringify(seenTable(at.table))).not.toMatch(/Secret|Kept|Held/);
		// Cleo is at the table, so sees into what is hidden from Ben alone.
		expect(seenTable(at.table, 'Cleo').pieces).toHaveLength(2);
		// A hand that is open to everyone is open to them too.
		const open = seenTable({ ...at.table, handsKnown: 'all' }).hands.Ana.pieces!;
		expect(open.map(({ face }) => face.words)).toEqual(['Held']);
	});

	it('shows what is in it to who sits at its place, and to nobody else', () => {
		const at = played();
		at.card('Ana', 'Spy', 20, 80);
		at.card('Ana', 'Map', 80, 50);
		expect(at.sees('Ana')).toEqual(['Spy', 'Map']);
		expect(at.sees('Ben')).toEqual(['Map']);
		// Someone with no place at the table is no part of it.
		expect(at.sees('Cleo')).toEqual(['Map']);
	});

	it('hides from one person alone, and from who sees into only one of two', () => {
		const from = played([{ ...ANAS, seers: { places: [0], but: true } }]);
		from.card('Ben', 'Plan', 20, 80);
		expect(from.sees('Ana')).toEqual([]);
		expect(from.sees('Ben')).toEqual(['Plan']);
		const both = played([ANAS, { ...ANAS, id: 'bens', seers: { people: ['Ben'] } }]);
		both.card('Ana', 'Plan', 20, 80);
		expect([...both.sees('Ana'), ...both.sees('Ben')]).toEqual([]);
	});

	it('leaves the log nothing to tell but that something was done', () => {
		const at = played();
		const id = at.card('Ana', 'Spy', 80, 50);
		at.act('Ana', { do: 'move', id, x: 20, y: 80 });
		expect(at.last()).not.toHaveProperty('words');
		at.act('Ana', { do: 'look', id });
		expect(at.last()).not.toHaveProperty('words');
		const die = { do: 'add', shape: 'die', sides: 6, words: '', colour: RED } as const;
		at.act('Ana', { ...die, count: 1, x: 20, y: 80 });
		at.act('Ana', { do: 'roll' });
		expect(at.last()).toMatchObject({ did: 'roll' });
		expect(at.last()).not.toHaveProperty('reads');
		// Of two rolled at once, it tells of the one everyone sees.
		at.act('Ana', { ...die, count: 1, x: 80, y: 50 });
		at.act('Ana', { do: 'roll' });
		expect(at.last().reads).toBe('1');
	});

	it('keeps its pieces from being touched by who can’t see them', () => {
		const at = played();
		const spy = at.card('Ana', 'Spy', 20, 80);
		for (const act of [
			{ do: 'move', id: spy, x: 80, y: 50 },
			{ do: 'turn-over', id: spy },
			{ do: 'look', id: spy },
			{ do: 'take', id: spy, to: 'hand' },
			{ do: 'remove', id: spy }
		] satisfies TableAct[])
			expect(at.act('Ben', act)).toBeUndefined();
		// Let go on one he can't know of, his card lies by itself.
		const own = at.card('Ben', 'Key', 80, 50);
		at.act('Ben', { do: 'move', id: own, x: 20, y: 80, onto: spy });
		expect(at.sees('Ana')).toEqual(['Spy', 'Key']);
	});

	it('gives a piece that comes out of it another id, so nobody can tell which it was', () => {
		const at = played();
		const id = at.card('Ana', 'Spy', 80, 50);
		at.act('Ana', { do: 'move', id, x: 20, y: 80 });
		expect(at.table.pieces.has(id)).toBe(true);
		const out = at.act('Ana', { do: 'move', id, x: 80, y: 50 })!;
		expect(out.gone).toEqual([id]);
		expect(out.set[0].id).not.toBe(id);
		at.act('Ben', { do: 'undo' });
		expect([...at.table.pieces.keys()]).toEqual([id]);
		expect(at.sees('Ben')).toEqual([]);
	});

	it('keeps what is taken off a pile in it', () => {
		// At its right edge, where the place beside the pile is outside.
		const at = played();
		const id = at.card('Ana', 'Spy', 35, 80);
		const other = at.card('Ana', 'Key', 35, 80);
		at.act('Ana', { do: 'move', id: other, x: 35, y: 80, onto: id });
		at.act('Ana', { do: 'take', id, to: 'table' });
		expect(at.sees('Ana')).toHaveLength(2);
		expect(at.sees('Ben')).toEqual([]);
	});

	it('lets a die neither roll out of it nor be lined up outside it', () => {
		const at = played();
		const die = { do: 'add', shape: 'die', sides: 6, words: '', colour: RED } as const;
		const { id } = at.act('Ana', { ...die, count: 1, x: 20, y: 80 })!.set[0];
		at.act('Ana', { do: 'roll' });
		const { rolls } = at.table.pieces.get(id)!.die!;
		const settle = (x: number) =>
			at.act('Ana', { do: 'settle', dice: [{ id, rolls: rolls!, x, y: 80 }] });
		expect(settle(80)).toBeUndefined();
		expect(settle(25)?.set[0].x).toBe(25);
		expect(at.act('Ana', { do: 'sort' })).toBeUndefined();
	});
});

describe('putting one on the table', () => {
	const shape = { x: 80, y: 50, width: 30, height: 20 };

	it('hides what is there from everyone but who it is for, until it is taken away', () => {
		const at = played([]);
		at.card('Ana', 'Plan', 80, 50);
		at.act('Ana', { do: 'area-add', ...shape, people: ['Ana'] });
		const [{ id }] = at.table.hidden!;
		expect([at.sees('Ana'), at.sees('Ben')]).toEqual([['Plan'], []]);
		at.act('Ana', { do: 'area-show', id, people: ['Ana', 'Ben'] });
		expect([at.sees('Ben'), at.sees('Cleo')]).toEqual([['Plan'], []]);
		at.act('Ana', { do: 'area-remove', id });
		expect(at.sees('Cleo')).toEqual(['Plan']);
		expect(at.table.hidden).toEqual([]);
		at.act('Ana', { do: 'undo' });
		expect(at.table.hidden).toMatchObject([{ id, x: 80, seers: { people: ['Ana', 'Ben'] } }]);
	});

	it('is changed by who sees into it, or by anyone once none of them is here', () => {
		const change: TableAct[] = [
			{ do: 'area-show', id: 'anas', people: ['Ben'] },
			{ do: 'area-move', id: 'anas', ...shape },
			{ do: 'area-remove', id: 'anas' }
		];
		for (const act of change) {
			expect(played().act('Ben', act)).toBeUndefined();
			expect(played().act('Ana', act)).toBeDefined();
			expect(played([ANAS], ['Ben', 'Cleo']).act('Ben', act)).toBeDefined();
		}
	});

	it('takes what is in it along when it is moved, so that shows nobody anything', () => {
		const table = played();
		table.card('Ana', 'Secret', 20, 80);
		table.card('Ana', 'Open', 100, 20);
		table.act('Ana', { do: 'area-move', ...SHAPE, x: 90, y: 60 });
		expect(table.sees('Ben')).toEqual(['Open']);
		expect(table.sees('Ana')).toEqual(['Secret', 'Open']);
		table.act('Ana', { do: 'undo' });
		expect(table.sees('Ben')).toEqual(['Open']);
		// Made smaller, it stays where it is, and so does what was in it.
		table.act('Ana', { do: 'area-move', ...SHAPE, x: 35, width: 10 });
		expect(table.sees('Ben')).toEqual(['Secret', 'Open']);
	});

	it('is not undone by someone it hides things from', () => {
		const at = played([]);
		at.act('Ana', { do: 'area-add', ...shape, people: ['Ana'] });
		expect(at.act('Ben', { do: 'undo' })).toBeUndefined();
		expect(at.act('Ana', { do: 'undo' })?.hidden).toEqual([]);
	});
});

describe('what others are told of what they can’t see', () => {
	const KINDS: HiddenArea = { ...ANAS, known: 'kinds' };
	/** Two cards, and a blue token with no words, which is the same on both its sides. */
	const filled = (area: HiddenArea, handsKnown?: Known) => {
		const table = played([area], undefined, handsKnown);
		table.card('Ana', 'Mask', 10, 75);
		table.card('Ana', 'Rope', 30, 75);
		const token = { shape: 'token', words: '', colour: ORANGE, count: 1 } as const;
		table.act('Ana', { do: 'add', ...token, x: 20, y: 85 });
		return table;
	};

	it('is nothing of an area, unless it says more', () => {
		expect(filled(ANAS).told('Ben').area).toBeUndefined();
		expect(filled({ ...ANAS, known: 'count' }).told('Ben').area).toEqual({ count: 3 });
	});

	it('is how many of each back, and nothing of a piece whose back gives it away', () => {
		const { count, kinds } = filled(KINDS).told('Ben').area;
		expect(count).toBe(3);
		expect(kinds?.map(({ shape, count }) => [shape, count])).toEqual([
			['card', 2],
			['token', 1]
		]);
		expect(JSON.stringify(kinds)).not.toMatch(/Mask|Rope|2c5fa8/);
	});

	it('is not told to who sees into it', () => {
		expect(filled(KINDS).told('Ana').area).toBeUndefined();
	});

	it('is as little as the strictest of two areas allows', () => {
		const over: HiddenArea = { ...SHAPE, id: 'over', x: 5, y: 75, width: 20, seers: {} };
		const table = played([KINDS, over]);
		table.card('Ana', 'Both', 10, 75);
		expect(table.told('Ben').area).toEqual({ count: 0, kinds: [] });
	});

	it('of a hand is the backs, or as much as the host chose', () => {
		const held = (known?: Known) => {
			const table = played([], undefined, known);
			table.act('Ana', { do: 'take', id: table.card('Ana', 'Mask', 100, 20), to: 'hand' });
			return table.told('Ben').hand;
		};
		expect(held()).toEqual({ count: 1, kinds: [{ shape: 'card', back: {}, count: 1 }] });
		expect(held('count')).toEqual({ count: 1 });
		expect(held('nothing')).toBeUndefined();
		expect(held('all')?.pieces).toMatchObject([{ face: { words: 'Mask' } }]);
	});

	it('leaves out of the log what was done where they are told nothing', () => {
		const table = played([ANAS], undefined, 'nothing');
		const id = table.card('Ana', 'Mask', 20, 80);
		table.act('Ana', { do: 'take', id, to: 'hand' });
		expect(table.reads('Ana')).toEqual(['add', 'draw']);
		expect(table.reads('Ben')).toEqual([]);
		// Out on the table, everyone sees it.
		const [held] = table.table.pieces.values();
		table.act('Ana', { do: 'play', id: held.id, x: 100, y: 20 });
		expect(table.reads('Ben')).toEqual(['play']);
	});

	it('keeps them from undoing what they aren’t told of, or anything before it with the same pieces', () => {
		const table = played();
		const id = table.card('Cleo', 'Mask', 100, 20);
		table.act('Ana', { do: 'move', id, x: 20, y: 80 });
		table.act('Ana', { do: 'rotate', id });
		expect(table.reads('Ben')).toEqual(['add', 'move']);
		expect(table.act('Ben', { do: 'undo' })).toBeUndefined();
		expect(table.act('Ana', { do: 'undo' })).toBeDefined();
		table.act('Ben', { do: 'undo' });
		expect(table.sees('Ben')).toEqual(['Mask']);
	});

	it('is changed by who sees into the area', () => {
		const table = filled(ANAS);
		expect(table.act('Ben', { do: 'area-tell', id: 'anas', known: 'count' })).toBeUndefined();
		table.act('Ana', { do: 'area-tell', id: 'anas', known: 'count' });
		expect(table.told('Ben').area).toEqual({ count: 3 });
		// Moved, it still says so.
		table.act('Ana', { do: 'area-move', ...SHAPE, x: 30 });
		expect(table.told('Ben').area).toEqual({ count: 3 });
	});
});

describe('the hidden areas in a file', () => {
	it('are read with the places that see into them, and nothing else', () => {
		const shape = { x: 20, y: 80, width: 40, height: 30 };
		const raw = [
			{ ...shape, angle: 225, id: 'theirs', seers: { places: [1, 1, 7], people: ['Ben'] } },
			{ ...shape, x: 9999, width: 0, seers: { but: true } },
			{ ...shape, width: 'wide' },
			null
		];
		let ids = 0;
		expect(readHiddenAreas(raw, TABLE_SIZE, 2, () => `id-${++ids}`)).toEqual([
			{ ...shape, id: 'id-1', angle: 45, seers: { places: [1] } },
			{ ...shape, id: 'id-2', x: 160, width: 4, seers: {} }
		]);
	});
});
