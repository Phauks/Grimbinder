import { keyedChange } from './keyed-change.ts';
import { describe, expect, it } from 'vitest';
import type { OpenTable } from './acts.ts';
import { SCRIPT_PIECE } from './piece-colours.ts';
import { MAX_PIECES, type Piece } from './pieces.ts';
import { changedButtons, readScriptButtons, readScriptWords } from './script-buttons.ts';
import { readScriptChange, scriptChange } from './script-change.ts';

const card = (id: string, more: Partial<Piece> = {}): Piece => ({
	...{ id, shape: 'card', size: { width: 6, height: 9 }, x: 10, y: 10, z: 1, turn: 0 },
	...{ pile: [{ front: { words: 'Cook' }, back: { words: 'Back' } }] },
	...more
});
const size = { width: 100, height: 100 };
const tableOf = (...pieces: Piece[]): OpenTable => ({
	seq: 0,
	size,
	log: [],
	pieces: new Map(pieces.map((piece) => [piece.id, piece]))
});
const nobody = new Set<string>();

describe("what a table's scripts change", () => {
	it('is read piece by piece, and is nothing at all when one is no piece', () => {
		const piece = card('a', { rev: 3, holder: 'ann' });
		const raw = { set: [{ piece: { ...piece, extra: 'x' }, was: 3 }], gone: [{ id: 'b', was: 0 }] };
		expect(readScriptChange(raw, size)).toEqual({
			set: [{ piece, was: 3 }],
			gone: [{ id: 'b', was: 0 }]
		});
		for (const bad of [
			null,
			{ set: [] },
			{ set: [{ piece: { ...piece, id: '../x' } }], gone: [] },
			{ set: [{ piece: { ...piece, shape: 'gun' } }], gone: [] },
			{ set: [], gone: [{ id: 'a' }] }
		])
			expect(readScriptChange(bad, size)).toBeUndefined();
	});

	it('is refused when a piece changed since, or goes to someone who is not here', () => {
		const table = tableOf(card('a', { rev: 2 }));
		const to = (piece: Piece, was?: number, people = nobody) =>
			scriptChange(table, { set: [{ piece, was }], gone: [] }, people);
		expect(to(card('a', { rev: 3 }), 2)).toEqual({ set: [card('a', { rev: 3 })], gone: [] });
		expect(to(card('a'), 1)).toBeUndefined();
		expect(to(card('a'))).toBeUndefined();
		expect(to(card('b'), 0)).toBeUndefined();
		expect(to(card('a', { holder: 'ann' }), 2)).toBeUndefined();
		expect(to(card('a', { holder: 'ann' }), 2, new Set(['ann']))).toBeDefined();
	});

	it('never puts more on the table than it holds', () => {
		const full = tableOf(...Array.from({ length: MAX_PIECES }, (_, i) => card(`p${i}`)));
		const set = [{ piece: card('new') }];
		expect(scriptChange(full, { set, gone: [] }, nobody)).toBeUndefined();
		expect(scriptChange(full, { set, gone: [{ id: 'p0', was: 0 }] }, nobody)).toBeDefined();
	});
});

describe('what they write', () => {
	const button = {
		...{ id: 'abc123:button:0', kind: 'button', x: 0, y: 0, width: 9, height: 4, turn: 0 },
		...{ label: 'Deal', size: 2 }
	};

	it('is a button only when every part of it is one', () => {
		expect(readScriptButtons([button])).toEqual([button]);
		const styled = { ...button, colour: SCRIPT_PIECE, ink: 'url(x)', clear: true, onclick: 'x' };
		expect(readScriptButtons([styled])).toEqual([{ ...button, colour: SCRIPT_PIECE, clear: true }]);
		for (const bad of [{ id: 'x' }, { kind: 'frame' }, { width: 1e9 }, { size: 0 }, { x: '1' }])
			expect(readScriptButtons([{ ...button, ...bad }]), JSON.stringify(bad)).toEqual([]);
	});

	it('is sent again only where it changed', () => {
		const [deal, clock, next] = ['0', '1', '2'].map((n) => ({
			...button,
			id: `abc123:button:${n}`
		}));
		const was = readScriptButtons([deal, clock]);
		const now = readScriptButtons([{ ...clock, label: '0:59' }, next]);
		const change = keyedChange(was, now)!;
		expect(change).toEqual({ set: now, gone: [deal.id] });
		expect(changedButtons(was, change)).toEqual(now);
		expect(keyedChange(now, now)).toBeUndefined();
		expect(changedButtons(was, keyedChange(undefined, [])!)).toEqual([]);
	});

	it("is cut to length, and is nothing when it's a word the app takes from nobody", () => {
		expect(readScriptWords('a'.repeat(50), 10)).toHaveLength(10);
		expect(readScriptWords(7, 10)).toBe('');
	});
});
