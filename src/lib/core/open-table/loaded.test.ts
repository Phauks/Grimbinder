import { describe, expect, it } from 'vitest';
import { picturesOf, readLoadedTable, withoutPicture } from './loaded.ts';
import { NO_PICTURE_COLOUR, PIECE_COLOURS } from './piece-colours.ts';
import { MAX_ABOUT, MAX_PIECES, TABLE_SIZE } from './pieces.ts';

const HASH = 'a'.repeat(64);
const side = { front: { words: 'Map', picture: { file: HASH } }, back: {} };
const piece = { id: 'from-file', shape: 'card', x: 10, y: 20, turn: 1, pile: [side] };
const read = (pieces: unknown[], more: object = {}) => {
	let ids = 0;
	return readLoadedTable(
		{ name: ' Inn ', size: TABLE_SIZE, pieces, ...more },
		() => `new-${++ids}`
	);
};

describe('a table sent to the room', () => {
	it('gives every piece an id of its own, never the one in the file', () => {
		expect(read([piece, piece])).toMatchObject({
			name: 'Inn',
			pieces: [
				{ id: 'new-1', x: 10, y: 20, z: 1, turn: 1 },
				{ id: 'new-2', z: 2 }
			]
		});
	});

	it('keeps only what a piece may have', () => {
		const [kept] = read([
			{
				...piece,
				holder: 'someone',
				rev: 9,
				script: 'print()',
				endless: true,
				pile: [
					{
						front: {
							words: 'x'.repeat(500),
							colour: 'url(//example.org)',
							picture: { file: '../a' }
						}
					}
				]
			}
		])!.pieces;
		expect(kept).toEqual({
			id: 'new-1',
			shape: 'card',
			x: 10,
			y: 20,
			z: 1,
			turn: 1,
			pile: [{ front: { words: 'x'.repeat(80) }, back: {} }]
		});
	});

	it('leaves out words the app takes from nobody', () => {
		const { colour } = PIECE_COLOURS[0];
		const rude = { ...piece, pile: [{ front: { words: 'faggot', colour } }] };
		const { name, pieces } = read([rude], { name: 'faggots' })!;
		expect(name).toBe('');
		expect(pieces[0].pile[0].front).toEqual({ colour });
	});

	it("keeps what a card's maker wrote about it, up to a limit, without words we take from nobody", () => {
		const about = (words: string) =>
			read([{ ...piece, pile: [{ front: { about: words } }] }])!.pieces[0].pile[0].front.about;
		expect(about('Cost: 24\nTags: Space')).toBe('Cost: 24\nTags: Space');
		expect(about('a'.repeat(MAX_ABOUT + 9))).toHaveLength(MAX_ABOUT);
		expect(about('faggot')).toBeUndefined();
	});

	it('takes a square only when it is on its sheet', () => {
		const on = (at: number) =>
			read([
				{
					...piece,
					pile: [{ front: { picture: { file: HASH, square: { columns: 2, rows: 2, at } } } }]
				}
			])!.pieces[0].pile[0].front.picture;
		expect(on(3)?.square).toEqual({ columns: 2, rows: 2, at: 3 });
		expect(on(4)).toEqual({ file: HASH });
	});

	it('keeps which pictures are upside down in their file', () => {
		const pictures = [true, 'yes'].map((over) => ({ file: HASH, over }));
		const pile = pictures.map((picture) => ({ front: { picture } }));
		const [kept] = read([{ ...piece, pile }])!.pieces;
		expect(kept.pile.map(({ front }) => front.picture?.over)).toEqual([true, undefined]);
	});

	it('shows no square of a sheet too large for the picture check to make out', () => {
		const square = { columns: 4, rows: 2, at: 0 };
		const [{ pile }] = read([
			{ ...piece, pile: [{ front: { picture: { file: HASH, square } } }] }
		])!.pieces;
		expect(pile[0].front.picture).toBeUndefined();
	});

	it('leaves out a piece that is no piece, and any past the most a table holds', () => {
		expect(read([{ ...piece, shape: 'dragon' }, { ...piece, x: -4 }, null])!.pieces).toEqual([]);
		expect(read(Array(MAX_PIECES + 5).fill(piece))!.pieces).toHaveLength(MAX_PIECES);
	});

	it('refuses what is no table, or more than a room keeps', () => {
		expect(readLoadedTable('table', String)).toBeUndefined();
		expect(read([piece], { size: { width: 5, height: 5 } })).toBeUndefined();
		const deck = { ...piece, pile: Array(200).fill(side) };
		expect(read(Array(60).fill(deck))).toBeUndefined();
	});

	it('names every picture it shows, in a bag too', () => {
		const other = 'b'.repeat(64);
		const { pieces } = read([
			piece,
			{
				...piece,
				shape: 'bag',
				inside: [{ shape: 'token', pile: [{ front: {}, back: { picture: { file: other } } }] }]
			}
		])!;
		expect([...picturesOf(pieces)]).toEqual([HASH, other]);
	});
});

describe('a picture that may not show', () => {
	const [bag] = read([
		{ ...piece, shape: 'bag', pile: [{ front: {}, back: {} }], inside: [{ ...piece }] },
		piece
	])!.pieces;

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
		const die = { ...bag, die: { sides: 2, side: 0, rolls: 0, faces } };
		expect(withoutPicture(die, HASH)).toMatchObject({ die: { faces: [{}, { words: '2' }] } });
		expect(withoutPicture(die, HASH)!.die.faces[0]).toEqual({});
	});
});
