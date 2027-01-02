import { describe, expect, it } from 'vitest';
import type { ShownPiece } from '../open-table/pieces.ts';
import { heardTable, streamHands, tableSeatId, type StreamTableMessage } from './stream-table.ts';

const piece = (id: string, x = 10): ShownPiece => ({
	id,
	shape: 'card',
	x,
	y: 20,
	z: 1,
	turn: 0,
	count: 1,
	face: { words: id }
});
const whole: StreamTableMessage = {
	type: 'stream-table',
	size: { width: 160, height: 100 },
	pieces: [piece('a'), piece('b')],
	hands: { s1: 2 }
};

describe('the table on its stream’s page', () => {
	it('follows each move from the whole of it', () => {
		const start = heardTable(undefined, whole);
		const held = heardTable(start, { type: 'stream-table-hold', id: 'a', x: 50, y: 60 });
		expect(held?.pieces.get('a')).toMatchObject({ x: 50, y: 60 });
		const moved = heardTable(held, {
			type: 'stream-table-change',
			set: [piece('a', 70), piece('c')],
			gone: ['b']
		});
		expect([...moved!.pieces.keys()]).toEqual(['a', 'c']);
		expect(moved?.pieces.get('a')?.x).toBe(70);
		expect(moved?.hands).toEqual({ s1: 2 });
		const dealt = heardTable(moved, {
			type: 'stream-table-change',
			set: [],
			gone: ['c'],
			hands: { s1: 3 }
		});
		expect(dealt?.hands).toEqual({ s1: 3 });
	});

	it('shows nothing until the whole of it has come', () => {
		const early = { type: 'stream-table-change', set: [piece('a')], gone: [] } as const;
		expect(heardTable(undefined, { ...early, set: [...early.set], gone: [] })).toBeUndefined();
	});

	it('names hands by seat, never by who is in the room', () => {
		const hands = streamHands('table-one', { 'member-1': 4 });
		expect(hands).toEqual({ [tableSeatId('table-one', 'member-1')]: 4 });
		expect(JSON.stringify(hands)).not.toContain('member-1');
		expect(tableSeatId('table-two', 'member-1')).not.toBe(tableSeatId('table-one', 'member-1'));
	});
});
