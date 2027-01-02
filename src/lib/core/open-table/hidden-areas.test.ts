import { describe, expect, it } from 'vitest';
import { changedTable, shownLine, type OpenTable, type TableAct } from './acts.ts';
import { isIn, keptFrom, readHiddenAreas, type HiddenArea } from './hidden-areas.ts';
import { shownPiece, TABLE_SIZE } from './pieces.ts';
import { actAtTable } from './play.ts';
import type { Seating } from './places.ts';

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
function played(hidden: readonly HiddenArea[] = [ANAS], here = ['Ana', 'Ben', 'Cleo']) {
	let table: OpenTable = {
		...{ seq: 0, size: TABLE_SIZE, pieces: new Map(), log: [] },
		...{ seating: SEATING, hidden }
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
			act(name, { do: 'add', shape: 'card', words, colour: '#c0392b', count: 1, x, y })!.set[0].id,
		sees: (name: string) => {
			const kept = keptFrom(table, name);
			return [...table.pieces.values()]
				.filter((piece) => piece.holder === undefined && !kept(piece))
				.map((piece) => shownPiece(piece).face.words);
		},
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
		const die = { do: 'add', shape: 'die', sides: 6, words: '', colour: '#c0392b' } as const;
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
		const die = { do: 'add', shape: 'die', sides: 6, words: '', colour: '#c0392b' } as const;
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
