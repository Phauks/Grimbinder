import { describe, expect, it } from 'vitest';
import { changedTable, readTableAct, shownLine, type OpenTable, type TableAct } from './acts.ts';
import type { TableClock } from './live-parts.ts';
import { readLoadedTable } from './loaded.ts';
import { PIECE_COLOURS } from './piece-colours.ts';
import { insideTray, shownPiece, TABLE_SIZE } from './pieces.ts';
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
	const add = (shape: 'die' | 'tray' | 'counter' | 'clock' | 'bag', more = {}) => {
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
		t.act({ do: 'roll', ids: [one] });
		expect(t.piece(one).die).toEqual({ sides: 6, up: 3, rolls: 1 });
		expect(t.log.at(-1)).toMatchObject({ did: 'roll', reads: '4' });
		// One that is locked is kept, as in a game of five dice.
		t.act({ do: 'lock', id: one, on: true });
		t.act({ do: 'roll' });
		expect(t.log.at(-1)).toMatchObject({ did: 'roll', count: 2, reads: '6, 1' });
		expect(t.piece(one).die?.up).toBe(3);
		expect(t.act({ do: 'roll', ids: [one] })).toBeUndefined();
		t.act({ do: 'undo' });
		expect(t.piece(two).die).toEqual({ sides: 6, up: 5 });
	});

	it('are picked to be rolled or sorted, the others staying as they are', () => {
		// Sides 6, 2, 4 and 2, then the first one again.
		const t = table(0.9, 0.2, 0.5, 0.2, 0);
		const dice = t.add('die', { count: 4 });
		t.act({ do: 'roll' });
		t.act({ do: 'roll', ids: [dice[0], 'no-such-die'] });
		expect(dice.map((id) => t.piece(id).die?.up)).toEqual([0, 1, 3, 1]);
		t.act({ do: 'sort' });
		expect(t.log.at(-1)).toMatchObject({ did: 'sort', count: 4 });
		const inOrder = [...dice].sort((a, b) => t.piece(a).x - t.piece(b).x);
		expect(inOrder.map((id) => t.piece(id).die?.up)).toEqual([0, 1, 1, 3]);
		expect(new Set(dice.map((id) => t.piece(id).y)).size).toBe(1);
		// Sorted already, so there is nothing to do or to undo.
		expect(t.act({ do: 'sort' })).toBeUndefined();
	});

	it('stay where they are in a Big roll, which everyone is told of', () => {
		const t = table();
		const [one] = t.add('die');
		const { x, y } = t.piece(one);
		t.act({ do: 'roll', ids: [one], big: true });
		expect(t.piece(one)).toMatchObject({ x, y, die: { rolls: 1, big: true } });
		t.act({ do: 'roll', ids: [one] });
		expect(t.piece(one).die).toMatchObject({ rolls: 2 });
		expect(t.piece(one).die).not.toHaveProperty('big');
		expect(readTableAct({ do: 'roll', big: 1 })).toEqual({ do: 'roll' });
		expect(readTableAct({ do: 'roll', big: true })).toEqual({ do: 'roll', big: true });
	});

	it('are sorted clear of a locked one', () => {
		const t = table();
		const [kept] = t.add('die');
		t.act({ do: 'lock', id: kept, on: true });
		const dice = t.add('die', { count: 5 });
		t.act({ do: 'sort' });
		const at = t.piece(kept);
		for (const id of dice) {
			const { x, y } = t.piece(id);
			expect(Math.hypot(x - at.x, y - at.y)).toBeGreaterThan(7);
		}
	});

	it('stay where they came to lie, unless they were rolled or locked since', () => {
		const t = table();
		const [one, two] = t.add('die', { count: 2 });
		t.act({ do: 'roll' });
		t.act({ do: 'lock', id: two, on: true });
		const was = t.piece(two);
		const lines = t.log.length;
		const settled = [one, two].map((id) => ({ id, rolls: 1, x: 20.04, y: 30 }));
		t.act({ do: 'settle', dice: settled });
		expect(t.piece(one)).toMatchObject({ x: 20, y: 30 });
		expect(t.piece(two)).toEqual(was);
		expect(t.log).toHaveLength(lines);
		t.act({ do: 'roll', ids: [one] });
		expect(t.act({ do: 'settle', dice: settled })).toBeUndefined();
	});

	it('go along with the tray they are in, and are sorted inside it', () => {
		const t = table(0.9, 0.1, 0.5);
		const [tray] = t.add('tray');
		const dice = t.add('die', { count: 3 });
		const [outside] = t.add('die', { x: 5, y: 5 });
		const before = t.piece(dice[0]);
		t.act({ do: 'move', id: tray, x: 90, y: 60 });
		expect(t.piece(dice[0])).toMatchObject({ x: before.x + 10, y: before.y + 10 });
		expect(t.piece(outside)).toMatchObject({ x: 5, y: 5 });
		t.act({ do: 'roll', ids: dice });
		t.act({ do: 'sort' });
		const inside = insideTray(t.piece(tray));
		for (const id of dice) {
			const { x, y } = t.piece(id);
			expect(x).toBeGreaterThan(inside.left);
			expect(x).toBeLessThan(inside.left + inside.width);
			expect(y).toBeGreaterThan(inside.top);
			expect(y).toBeLessThan(inside.top + inside.height);
		}
		t.act({ do: 'undo' });
		t.act({ do: 'undo' });
		t.act({ do: 'undo' });
		expect(t.piece(dice[0])).toMatchObject({ x: before.x, y: before.y });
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
		() => 'id',
		() => 0
	);
	expect(read?.pieces).toMatchObject([
		{ clock: { mode: 'up', durationMs: 0, elapsedMs: 5, startedAt: 9 } },
		{ die: { sides: 2, up: 1, faces: [face, { words: 'Tails' }] } }
	]);
	expect(JSON.stringify(read)).not.toContain('more');
});
