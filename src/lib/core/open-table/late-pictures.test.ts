import { describe, expect, it } from 'vitest';
import { readPicturesCame, withoutPicture, withPicturesCame } from './late-pictures.ts';
import { NO_PICTURE_COLOUR, PIECE_COLOURS } from './piece-colours.ts';
import type { Piece } from './pieces.ts';

const HASH = 'a'.repeat(64);
const NAME = 'e'.repeat(64);
const at = { x: 50, y: 50, z: 1, turn: 0 };
const map = { front: { words: 'Map', picture: { file: HASH } }, back: {} };
const bag: Piece = {
	...at,
	id: 'bag',
	shape: 'bag',
	pile: [{ front: {}, back: {} }],
	inside: [{ shape: 'token', pile: [map] }]
};

describe('a picture that may not show', () => {
	it('comes off every side it is on, in a bag too, which shows its words', () => {
		const plain = { words: 'Map', colour: NO_PICTURE_COLOUR };
		expect(withoutPicture(bag, HASH)).toEqual({
			...bag,
			inside: [{ ...bag.inside![0], pile: [{ front: plain, back: {} }] }]
		});
		expect(withoutPicture(bag, 'b'.repeat(64))).toBeUndefined();
	});

	it("leaves a die's side the die's own colour", () => {
		const faces = [{ picture: { file: HASH } }, { words: '2' }];
		const die = { die: { sides: 2, side: 0, rolls: 0, faces } };
		expect(withoutPicture(die, HASH)).toEqual({
			die: { ...die.die, faces: [{}, { words: '2' }] }
		});
	});
});

describe('a picture that comes once its piece is out', () => {
	const square = { columns: 3, rows: 2, at: 4 };
	const waiting = (more: object = {}) => ({
		words: 'Map',
		colour: NO_PICTURE_COLOUR,
		waits: { file: NAME, ...more }
	});
	const board: Piece = {
		...at,
		id: 'board',
		shape: 'board',
		size: { width: 40, height: 40, waits: NAME },
		pile: [{ front: waiting(), back: waiting({ square }) }]
	};
	const came = new Map([[NAME, { file: HASH, ratio: 2 }]]);

	it('shows on every side that waits for it, and gives the piece its shape', () => {
		expect(withPicturesCame(board, came)).toEqual({
			...board,
			size: { width: 40, height: 20 },
			pile: [
				{
					front: { words: 'Map', picture: { file: HASH } },
					back: { words: 'Map', picture: { file: HASH, square } }
				}
			]
		});
		const other = new Map([['f'.repeat(64), { file: HASH, ratio: 2 }]]);
		expect(withPicturesCame(board, other)).toBeUndefined();
	});

	it('leaves the words when it never will, and the colour the file gave the side', () => {
		expect(withPicturesCame(board, new Map([[NAME, undefined]]))).toEqual({
			...board,
			size: { width: 40, height: 40 },
			pile: [
				{
					front: { words: 'Map', colour: NO_PICTURE_COLOUR },
					back: { words: 'Map', colour: NO_PICTURE_COLOUR }
				}
			]
		});
		const { colour } = PIECE_COLOURS[0];
		const red = { pile: [{ ...waiting(), colour }] };
		expect(withPicturesCame(red, came)).toEqual({
			pile: [{ words: 'Map', colour, picture: { file: HASH } }]
		});
	});

	it('comes to what an undo brings back too', () => {
		const line = { id: 'line', did: 'move', before: [board], added: [] };
		expect(withPicturesCame(line, came)?.before[0].size).toEqual({ width: 40, height: 20 });
	});

	it('is read from what the host sends, with anything else left out', () => {
		const read = readPicturesCame({
			pictures: { [NAME]: { file: HASH, ratio: 2 }, [HASH]: null, link: { file: HASH, ratio: 1 } },
			last: true
		});
		expect(read).toEqual({
			pictures: new Map([
				[NAME, { file: HASH, ratio: 2 }],
				[HASH, undefined]
			]),
			last: true
		});
		expect(readPicturesCame({ pictures: { [NAME]: { file: HASH, ratio: 0 } } })).toEqual({
			pictures: new Map([[NAME, undefined]]),
			last: false
		});
		expect(readPicturesCame([])).toBeUndefined();
	});
});
