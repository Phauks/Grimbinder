import { describe, expect, it } from 'vitest';
import type { ShownPiece } from './pieces.ts';
import { canRead, readableOn } from './readable.ts';

const piece = (id: string, more: Partial<ShownPiece> = {}): ShownPiece => ({
	id,
	shape: 'card',
	x: 0,
	y: 0,
	z: 0,
	turn: 0,
	count: 1,
	face: {},
	...more
});

describe('what can be read up close', () => {
	it('is a card with its front up, and a token or board with something on it', () => {
		expect(canRead(piece('a'))).toBe(true);
		expect(canRead(piece('a', { down: true }))).toBe(false);
		expect(canRead(piece('a', { count: 0, use: { as: 'discard' } }))).toBe(false);
		expect(canRead({ id: 'held', shape: 'card', face: {} })).toBe(true);
		expect(canRead(piece('a', { shape: 'token', face: { words: '3' } }))).toBe(false);
		expect(canRead(piece('a', { shape: 'board', face: { about: 'Move twice.' } }))).toBe(true);
		expect(canRead(piece('a', { shape: 'bag', face: { about: 'Coins' } }))).toBe(false);
	});

	it('goes along the rows of the table, whatever was put down last', () => {
		const order = readableOn([
			piece('below', { x: 1, y: 40, z: 9 }),
			piece('right', { x: 30, y: 10, z: 1 }),
			piece('hidden', { x: 20, y: 11, down: true }),
			piece('left', { x: 10, y: 13, z: 5 })
		]);
		expect(order.map(({ id }) => id)).toEqual(['left', 'right', 'below']);
	});
});
