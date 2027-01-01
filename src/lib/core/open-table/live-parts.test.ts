import { describe, expect, it } from 'vitest';
import { changedTable, readTableAct, shownLine, type OpenTable, type TableAct } from './acts.ts';
import type { TableClock } from './live-parts.ts';
import { readLoadedTable } from './loaded.ts';
import { PIECE_COLOURS } from './piece-colours.ts';
import { shownPiece, TABLE_SIZE } from './pieces.ts';
import { actAtTable } from './play.ts';

/** A table whose dice come up as `chance` says, one after another. */
function table(...chance: number[]) {
	let out: OpenTable = { seq: 0, size: TABLE_SIZE, pieces: new Map(), log: [] };
	let [ids, now] = [0, 1000];
	const act = (what: TableAct, name = 'Ana') => {
		const read = readTableAct(JSON.parse(JSON.stringify(what)))!;
		const change = actAtTable(out, read, {
			...{ member: name, name, people: ['Ana'], now },
			id: () => `id-${++ids}`,
			random: () => chance.shift() ?? 0
		});
		if (!change || change === 'full') return undefined;
		out = changedTable(out, change);
		return change;
	};
	const add = (shape: 'die' | 'counter' | 'clock' | 'bag', more = {}) => {
		const colour = PIECE_COLOURS[0].colour;
		const sides = shape === 'die' ? { sides: 6 as const } : {};
		const place = { x: 80, y: 50 };
		const what = { shape, words: '', colour, count: 1, ...sides, ...place, ...more };
		return act({ do: 'add', ...what })!.set.map(({ id }) => id);
	};
	return {
		act,
		add,
		later: (ms: number) => void (now += ms),
		piece: (id: string) => shownPiece(out.pieces.get(id)!),
		get log() {
			return out.log.map(shownLine);
		}
	};
}

describe('dice at the open table', () => {
	it('lie in a row and are rolled one by one or together, which the log tells', () => {
		const t = table(0.5, 0.99, 0, 0.2);
		const [one, two, three] = t.add('die', { count: 3 });
		expect(t.piece(two).x - t.piece(one).x).toBeCloseTo(t.piece(three).x - t.piece(two).x);
		t.act({ do: 'roll', id: one });
		expect(t.piece(one).die).toEqual({ sides: 6, up: 3, rolls: 1 });
		expect(t.log.at(-1)).toMatchObject({ did: 'roll', reads: '4' });
		// One that is locked is kept, as in a game of five dice.
		t.act({ do: 'lock', id: one, on: true });
		t.act({ do: 'roll-all' });
		expect(t.log.at(-1)).toMatchObject({ did: 'roll', count: 2, reads: '6, 1' });
		expect(t.piece(one).die?.up).toBe(3);
		expect(t.act({ do: 'roll', id: one })).toBeUndefined();
		t.act({ do: 'undo' });
		expect(t.piece(two).die).toEqual({ sides: 6, up: 5 });
	});

	it('go in a bag and come out of it as they were, and never make a pile', () => {
		const t = table();
		const [[die, other], [bag]] = [t.add('die', { count: 2 }), t.add('bag')];
		t.act({ do: 'side', id: die, up: 1 });
		t.act({ do: 'move', id: die, x: 80, y: 50, onto: other });
		expect(t.piece(other).count).toBe(1);
		t.act({ do: 'move', id: die, x: 80, y: 50, onto: bag });
		expect(t.piece(bag).count).toBe(1);
		const out = t.act({ do: 'take', id: bag, to: 'table' })!.set.at(-1)!;
		expect(out.die).toMatchObject({ sides: 6, up: 1 });
		// Nothing of theirs is hidden, so they have no other side and no place in a hand.
		expect(t.act({ do: 'turn-over', id: out.id })).toBeUndefined();
		expect(t.act({ do: 'take', id: out.id, to: 'hand' })).toBeUndefined();
	});
});

describe('counters and clocks at the open table', () => {
	it('count for everyone who presses, as one line for each, undone as one', () => {
		const t = table();
		const [id] = t.add('counter');
		for (const by of [1, 1, 1]) t.act({ do: 'count', id, by });
		t.act({ do: 'count', id, by: -5 }, 'Ben');
		expect(t.piece(id).counter).toBe(-2);
		expect(t.log.slice(1)).toMatchObject([
			{ by: 'Ana', did: 'count', reads: '3' },
			{ by: 'Ben', did: 'count', reads: '-2' }
		]);
		t.act({ do: 'undo' });
		t.act({ do: 'undo' });
		expect(t.piece(id).counter).toBe(0);
	});

	it('start, pause and go on', () => {
		const t = table();
		const [id] = t.add('clock');
		const step = (to: 'go' | 'pause' | 'up') => t.act({ do: 'clock', id, step: { to } });
		// The time of day always goes.
		expect(step('go')).toBeUndefined();
		t.act({ do: 'clock', id, step: { to: 'down', seconds: 60 } });
		step('go');
		t.later(20_000);
		step('pause');
		const clock: TableClock = { mode: 'down', durationMs: 60_000, elapsedMs: 20_000 };
		expect(t.piece(id).clock).toEqual(clock);
		expect(step('pause')).toBeUndefined();
		step('up');
		expect(t.piece(id).clock).toEqual({ mode: 'up', durationMs: 0, elapsedMs: 0 });
	});
});

it('takes none from a file that lacks what it has to have', () => {
	const face = { colour: PIECE_COLOURS[0].colour };
	const piece = { x: 1, y: 1, pile: [{ front: face, back: face }] };
	const clock = { mode: 'up', durationMs: 0, elapsedMs: 5, startedAt: 9, more: 'x' };
	const read = readLoadedTable(
		{
			size: TABLE_SIZE,
			pieces: [
				{ ...piece, shape: 'die', die: { sides: 7, up: 0 } },
				{ ...piece, shape: 'die', die: { sides: 6, up: 6 } },
				{ ...piece, shape: 'counter', counter: 'many' },
				{ ...piece, shape: 'clock' },
				{ ...piece, shape: 'clock', clock },
				{ ...piece, shape: 'die', die: { sides: 2, up: 1, faces: [face, { words: 'Tails' }] } }
			]
		},
		() => 'id'
	);
	expect(read?.pieces).toMatchObject([
		{ clock: { mode: 'up', durationMs: 0, elapsedMs: 5, startedAt: 9 } },
		{ die: { sides: 2, up: 1, faces: [face, { words: 'Tails' }] } }
	]);
	expect(JSON.stringify(read)).not.toContain('more');
});
