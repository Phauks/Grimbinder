import { describe, expect, it } from 'vitest';
import { MAX_PIECES, TABLE_SIZE } from '../open-table/pieces.ts';
import { layTable, pictureCopies, withPictures } from './to-table.ts';

const FRONTS = 'https://example.org/fronts.png';
const BACK = 'https://example.org/back.png';
const sheet = { FaceURL: FRONTS, BackURL: BACK, NumWidth: 10, NumHeight: 7 };
const at = (posX: number, posZ: number, more: object = {}) => ({
	Transform: { posX, posY: 1, posZ, rotX: 0, rotY: 180, rotZ: 0, scaleX: 1, scaleZ: 1, ...more }
});
const token = (Nickname: string, posX = 0, posZ = 0, more: object = {}) => ({
	Name: 'Custom_Token',
	Nickname,
	CustomImage: { ImageURL: `https://example.org/${Nickname}.png` },
	...at(posX, posZ),
	...more
});
const lay = (...ObjectStates: object[]) => layTable({ ObjectStates }, 'A table');
const file = (n: number) => String(n).repeat(64);

describe('a Tabletop Simulator table laid out on the open table', () => {
	it('puts each piece where it lay, the far side of the table at the top', () => {
		const { size, pieces } = lay(token('near', -5, -5), token('far', 5, 5));
		expect(size).toEqual(TABLE_SIZE);
		const [near, far] = pieces;
		expect(near.x).toBeLessThan(far.x);
		expect(near.y).toBeGreaterThan(far.y);
		expect((near.x + far.x) / 2).toBe(TABLE_SIZE.width / 2);
		expect((near.y + far.y) / 2).toBe(TABLE_SIZE.height / 2);
	});

	it('has a place by the hand of each colour, in the order colours are given out', () => {
		const hand = (FogColor: string, posX: number, posZ: number, rotY = 0) => ({
			Name: 'HandTrigger',
			FogColor,
			...at(posX, posZ, { rotY })
		});
		const { seating, origin, pieces } = lay(
			...[token('map'), hand('Blue', 9, -10), hand('White', 0, -10), hand('White', 5, -10)],
			hand('Black', 1, 1)
		);
		expect(seating?.middle).toEqual(origin);
		const [white, blue] = seating!.places;
		expect(seating?.places).toHaveLength(2);
		expect(white.x).toBe(pieces[0].x);
		expect(white.y).toBeGreaterThan(pieces[0].y);
		expect(blue.x).toBeGreaterThan(white.x);

		// Seen from the far side, its players are at the foot of ours all the same.
		const far = lay(hand('White', 0, 10, 180), hand('Blue', 9, 10, 180));
		expect(far.seating!.places[0].y).toBeGreaterThan(far.origin.y);
		expect(far.seating!.places[1].x).toBeLessThan(far.seating!.places[0].x);
		expect(lay(token('map')).seating).toBeUndefined();
	});

	it('makes hidden areas of its hidden zones, seen from the place of their colour', () => {
		const zone = (FogColor: string, posX: number, posZ: number, more: object = {}, own = {}) => ({
			...{ Name: 'FogOfWarTrigger', FogColor, FogReverseHiding: false, ...own },
			...at(posX, posZ, { posY: 3, rotY: 0, scaleX: 8, scaleY: 5, scaleZ: 4, ...more })
		});
		const hand = (FogColor: string, posX: number, more: object = {}) => ({
			Name: 'HandTrigger',
			FogColor,
			...at(posX, -10, { rotY: 0, scaleX: 10, scaleY: 5, scaleZ: 4, ...more })
		});
		const hands = [hand('Blue', 9), hand('White', -9)];
		const { hidden, pieces, size } = lay(
			...[
				...hands,
				token('behind', 9, -4),
				zone('Blue', 9, -4),
				zone('White', -9, -4, { rotY: 90 })
			],
			...[zone('Grey', 0, 30, { rotY: 205 }), zone('White', 0, 0, {}, { FogReverseHiding: true })],
			// Under the table, over its colour's own hand, and hiding from nobody.
			...[zone('Blue', 0, 0, { posY: -4 }), zone('Blue', 9, -10)],
			zone('Grey', 0, 0, {}, { FogReverseHiding: true })
		);
		const [{ x, y }] = pieces;
		expect(hidden).toEqual([
			{ x, y, width: 36, height: 18, seers: { places: [1] } },
			{ x: expect.any(Number), y, width: 18, height: 36, seers: { places: [0] } },
			expect.objectContaining({ angle: 25, seers: {} }),
			expect.objectContaining({ seers: { places: [0], but: true } })
		]);
		// An empty one far from every piece is on the table too.
		expect(hidden![2].y).toBeGreaterThan(0);
		expect(size.height).toBeGreaterThan(TABLE_SIZE.height);
	});

	it('leaves hands open when the game plays with them so', () => {
		const known = (Hands: object) =>
			layTable({ ObjectStates: [token('one')], Hands }, 'A table').handsKnown;
		expect(known({ Enable: true, Hiding: 0 })).toBeUndefined();
		expect(known({ Enable: true, Hiding: 2 })).toBe('all');
		expect(known({ Enable: true, Hidding: 2 })).toBe('all');
	});

	it('grows for a table wider than ours', () => {
		const { size, pieces } = lay(token('left', -40), token('right', 40));
		expect(size.width).toBeGreaterThan(TABLE_SIZE.width);
		for (const { x } of pieces) {
			expect(x).toBeGreaterThan(0);
			expect(x).toBeLessThan(size.width);
		}
	});

	it('reads which way up a piece is, and its quarter turns', () => {
		const { pieces } = lay(
			token('up'),
			token('over', 0, 0, at(0, 0, { rotZ: 180 })),
			token('sideways', 0, 0, at(0, 0, { rotY: 270 }))
		);
		expect(pieces.map(({ down, turn }) => [!!down, turn])).toEqual([
			[false, 0],
			[true, 0],
			[false, 1]
		]);
	});

	it("reads a card's notes, without the marks that colour them, and a long name whole", () => {
		const name = 'This device can change alcohol into gold! Watch!';
		const card = {
			Name: 'CardCustom',
			CardID: 300,
			Nickname: name,
			Description: 'Wins with the [83384D]Red Team[-].\nOnce.',
			CustomDeck: { 3: sheet },
			...at(0, 0)
		};
		const [{ front }] = lay(card).pieces[0].pile;
		expect(front).toMatchObject({ words: name, about: 'Wins with the Red Team.\nOnce.' });
	});

	it('keeps a deck in order, each card a square of its sheet', () => {
		const deck = (rotZ: number) => ({
			Name: 'DeckCustom',
			Nickname: 'Roles',
			CustomDeck: { 3: sheet },
			ContainedObjects: [
				{ Name: 'Card', CardID: 300, Nickname: 'Baker' },
				{ Name: 'Card', CardID: 312 }
			],
			...at(0, 0, { rotZ })
		});
		const [up, down] = lay(deck(0), deck(180)).pieces;
		expect(up.pile[0].front).toEqual({
			words: 'Baker',
			picture: { file: FRONTS, square: { columns: 10, rows: 7, at: 0 } }
		});
		expect(up.pile[1].front.picture?.square?.at).toBe(12);
		expect(up.pile[0].back).toEqual({ words: 'Roles', picture: { file: BACK } });
		// The first card is the one on top of a deck lying face down.
		expect(down.pile.at(-1)?.front.words).toBe('Baker');
	});

	it("reads an older deck's cards from their numbers alone", () => {
		const [deck] = lay({
			Name: 'Deck',
			DeckIDs: [100, 100, 101],
			CustomDeck: { 1: sheet },
			...at(0, 0)
		}).pieces;
		expect(deck.pile.map(({ front }) => front.picture?.square?.at)).toEqual([0, 0, 1]);
	});

	it('empties a bag in a bag into it, and never runs an endless one out', () => {
		const { pieces } = lay(
			{
				Name: 'Bag',
				Nickname: 'Box',
				ContainedObjects: [
					token('one'),
					{ Name: 'Bag', ContainedObjects: [token('two')], ...at(0, 0) }
				],
				...at(0, 0)
			},
			{ Name: 'Infinite_Bag', ContainedObjects: [token('coin')], ...at(9, 0) }
		);
		const words = pieces.map(({ inside }) => inside?.map(({ pile }) => pile[0].front.words));
		expect(words).toEqual([['one', 'two'], ['coin']]);
		expect(pieces.map(({ endless }) => endless)).toEqual([undefined, true]);
	});

	it('shows a 3D piece by its name, and leaves zones, scenery and stray pieces out', () => {
		const { pieces, leftOut } = lay(
			{ Name: 'Custom_Model', Nickname: 'Castle', ColorDiffuse: { r: 1, g: 0, b: 0 }, ...at(0, 0) },
			{ Name: 'Custom_Model', Nickname: 'Wall', Locked: true, ...at(0, 0) },
			{ Name: 'ScriptingTrigger', ...at(0, 0) },
			token('miles away', 5000)
		);
		expect(pieces).toHaveLength(1);
		expect(pieces[0]).toMatchObject({
			shape: 'token',
			pile: [{ front: { words: 'Castle', colour: expect.stringMatching(/^.ff0+$/) } }]
		});
		expect(leftOut).toBe(2);
	});

	it('keeps those with pictures when there are too many', () => {
		const plain = Array.from({ length: MAX_PIECES }, () => ({ Name: 'BlockSquare', ...at(0, 0) }));
		const { pieces, leftOut } = lay(...plain, token('map'));
		expect(pieces).toHaveLength(MAX_PIECES);
		expect(leftOut).toBe(1);
		expect(pieces.some(({ pile }) => pile[0].front.words === 'map')).toBe(true);
	});

	it('swaps each link for its picture in the room, and takes its shape from it', () => {
		const layout = lay(token('wide'), token('gone', 5));
		const [wide, gone] = pictureCopies(layout).map(({ link }) => link);
		expect([wide, gone]).toEqual(['https://example.org/wide.png', 'https://example.org/gone.png']);
		const pieces = withPictures(layout, new Map([[wide, { file: file(1), ratio: 2 }]]));
		expect(pieces[0].pile[0].front.picture).toEqual({ file: file(1) });
		expect(pieces[0].size!.width / pieces[0].size!.height).toBeCloseTo(2);
		// One that couldn't be copied says its name instead, and never the link.
		expect(pieces[1].pile[0].front).toMatchObject({ words: 'gone' });
		expect(JSON.stringify(pieces)).not.toContain('https://');
	});

	it('copies only the parts of a large sheet its cards are on, a few cards to each', () => {
		// Of 10 across and 7 down: two in the first part, and the last card, alone in its corner.
		const layout = lay({
			Name: 'Deck',
			DeckIDs: [100, 111, 169],
			CustomDeck: { 1: sheet },
			...at(0, 0)
		});
		const copies = pictureCopies(layout);
		const whole = { columns: 10, rows: 7 };
		expect(copies.map(({ link, part }) => [link, part])).toEqual([
			[BACK, undefined],
			[FRONTS, { ...whole, column: 0, row: 0, across: 3, down: 2 }],
			[FRONTS, { ...whole, column: 9, row: 6, across: 1, down: 1 }]
		]);
		const room = new Map(copies.map(({ key }, i) => [key, { file: file(i), ratio: 1 }]));
		const [deck] = withPictures(layout, room);
		expect(deck.pile.map(({ front }) => front.picture)).toEqual([
			{ file: file(1), square: { columns: 3, rows: 2, at: 0 } },
			{ file: file(1), square: { columns: 3, rows: 2, at: 4 } },
			{ file: file(2) }
		]);
	});

	it('copies a small sheet whole', () => {
		const layout = lay({
			Name: 'Deck',
			DeckIDs: [100, 105],
			CustomDeck: { 1: { ...sheet, NumWidth: 2, NumHeight: 3 } },
			...at(0, 0)
		});
		expect(pictureCopies(layout)).toContainEqual({ key: FRONTS, link: FRONTS });
	});
});
