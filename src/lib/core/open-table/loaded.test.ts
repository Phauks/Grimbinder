import { describe, expect, it } from 'vitest';
import { picturesOf, readLoadedTable } from './loaded.ts';
import { PIECE_COLOURS } from './piece-colours.ts';
import { MAX_ABOUT, MAX_PIECES, MAX_PILE, MAX_SIDES, shownPiece, TABLE_SIZE } from './pieces.ts';

const HASH = 'a'.repeat(64);
const side = { front: { words: 'Map', picture: { file: HASH } }, back: {} };
const piece = { id: 'from-file', shape: 'card', x: 10, y: 20, turn: 1, pile: [side] };
const read = (pieces: unknown[], more: object = {}) => {
	let ids = 0;
	return readLoadedTable(
		{ name: ' Inn ', size: TABLE_SIZE, pieces, ...more },
		() => `new-${++ids}`,
		() => 0
	);
};

describe('a table sent to the room', () => {
	it('shuffles the decks that start shuffled, and tells nobody that they were', () => {
		const pile = ['1', '2', '3'].map((words) => ({ front: { words }, back: {} }));
		const deck = { ...piece, name: 'Shops', pile };
		const [mixed, plain] = read([{ ...deck, shuffled: true }, deck])!.pieces;
		expect(mixed.pile.map(({ front }) => front.words)).toEqual(['2', '3', '1']);
		expect(plain.pile.map(({ front }) => front.words)).toEqual(['1', '2', '3']);
		expect(mixed).not.toHaveProperty('shuffled');
		expect(shownPiece(mixed)).toMatchObject({ name: 'Shops', count: 3 });
	});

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
		expect(readLoadedTable('table', String, Math.random)).toBeUndefined();
		expect(read([piece], { size: { width: 5, height: 5 } })).toBeUndefined();
		const deck = { ...piece, pile: Array(MAX_PILE).fill(side) };
		expect(read(Array(MAX_SIDES / MAX_PILE + 1).fill(deck))).toBeUndefined();
	});

	it('keeps the places people sit at, with nobody in them yet', () => {
		const seating = {
			middle: { x: 80, y: 50 },
			places: [{ x: 80, y: 90, who: 'ann' }, { x: 999, y: 5 }, 'x']
		};
		expect(read([], { seating })?.seating).toEqual({
			middle: { x: 80, y: 50 },
			places: [
				{ x: 80, y: 90 },
				{ x: TABLE_SIZE.width, y: 5 }
			]
		});
		for (const none of [undefined, { places: [] }, { ...seating, places: [] }])
			expect(read([], { seating: none })?.seating).toBeUndefined();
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
