import { describe, expect, it } from 'vitest';
import { NO_PICTURE_COLOUR } from '../open-table/piece-colours.ts';
import {
	facesIn,
	MAX_FACES,
	MAX_PIECE_LENGTH,
	MAX_PIECES,
	MAX_PILE,
	TABLE_SIZE
} from '../open-table/pieces.ts';
import { pictureCopies, withPictures } from '../open-table/table-pictures.ts';
import { layTable } from './to-table.ts';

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

	it('shows a 3D piece by its name, and leaves zones and scenery out', () => {
		const { pieces, leftOut } = lay(
			{ Name: 'Custom_Model', Nickname: 'Castle', ColorDiffuse: { r: 1, g: 0, b: 0 }, ...at(0, 0) },
			{ Name: 'Custom_Model', Nickname: 'Wall', Locked: true, ...at(0, 0) },
			{ Name: 'ScriptingTrigger', ...at(0, 0) }
		);
		expect(pieces).toHaveLength(1);
		expect(pieces[0]).toMatchObject({
			shape: 'token',
			pile: [{ front: { words: 'Castle', colour: expect.stringMatching(/^.ff0+$/) } }]
		});
		expect(leftOut).toBe(1);
	});

	it('keeps a piece miles away, at the edge', () => {
		const { size, pieces, leftOut } = lay(token('here'), token('miles away', 5000));
		expect(leftOut).toBe(0);
		const away = pieces.find(({ pile }) => pile[0].front.words === 'miles away')!;
		expect(away.x).toBeGreaterThan(size.width - 20);
		expect(away.x).toBeLessThanOrEqual(size.width);
	});

	const CARDS = MAX_PILE + 200;
	const cards = (length: number) =>
		Array.from({ length }, (_, i) => ({ Name: 'Card', CardID: 300 + (i % 70), Nickname: `${i}` }));
	const wordsOf = (pile: { front: { words?: string } }[]) => pile.map(({ front }) => front.words);

	it('lays a deck too tall for one pile out as more of them, its top card on top', () => {
		const deck = { Name: 'Deck', GUID: 'abc123', CustomDeck: { 3: sheet }, ...at(0, 0) };
		const { pieces, lostCards } = lay({ ...deck, ContainedObjects: cards(CARDS) });
		expect(pieces.map(({ pile }) => pile.length)).toEqual([MAX_PILE, 200]);
		expect(pieces.map(({ ref }) => ref)).toEqual(['abc123', undefined]);
		expect(wordsOf(pieces[0].pile).at(-1)).toBe(`${CARDS - 1}`);
		expect(wordsOf([...pieces[1].pile, ...pieces[0].pile])).toEqual(
			cards(CARDS).map(({ Nickname }) => Nickname)
		);
		expect(pieces[1].x).toBeGreaterThan(pieces[0].x);
		expect(lostCards).toBe(0);
	});

	it('lays a bag too full for one out as more of them', () => {
		const deck = (i: number) => ({
			Name: 'Deck',
			Nickname: `${i}`,
			CustomDeck: { 3: sheet },
			ContainedObjects: cards(700),
			...at(0, 0)
		});
		const { pieces } = lay({
			Name: 'Bag',
			ContainedObjects: [deck(1), deck(2), deck(3)],
			...at(0, 0)
		});
		expect(pieces.map(({ inside }) => inside!.length)).toEqual([2, 1]);
		for (const piece of pieces) expect(facesIn(piece as never)).toBeLessThanOrEqual(MAX_FACES);
	});

	it('splits a deck with too much written on its cards for one pile', () => {
		const written = cards(MAX_PILE).map((card) => ({ ...card, Description: 'x'.repeat(600) }));
		const deck = { Name: 'Deck', CustomDeck: { 3: sheet }, ...at(0, 0) };
		const { pieces } = lay({ ...deck, ContainedObjects: written });
		expect(pieces.length).toBeGreaterThan(1);
		expect(pieces.reduce((sum, { pile }) => sum + pile.length, 0)).toBe(MAX_PILE);
		for (const piece of pieces) expect(JSON.stringify(piece).length).toBeLessThan(MAX_PIECE_LENGTH);
	});

	it('finds cards however many bags deep they are', () => {
		const deep = (left: number): object => ({
			Name: 'Bag',
			ContainedObjects: [left ? deep(left - 1) : token('found')],
			...at(0, 0)
		});
		expect(wordsOf(lay(deep(9)).pieces[0].inside!.map(({ pile }) => pile[0]))).toEqual(['found']);
	});

	it("keeps a card it can't show, and knows the playing cards every table has", () => {
		const { pieces } = lay(
			{ Name: 'Card', CardID: 300, Nickname: 'Mystery', ...at(0, 0) },
			{ Name: 'Card', CardID: 300, Nickname: 'Broken', CustomDeck: { 3: {} }, ...at(0, 0) }
		);
		expect(pieces.map(({ pile }) => pile[0].front)).toEqual([
			{ words: 'Mystery', colour: NO_PICTURE_COLOUR },
			{ words: 'Broken', colour: NO_PICTURE_COLOUR }
		]);
	});

	it('reads a name and a link written once for each language', () => {
		const { pieces } = lay({
			...token('map'),
			Nickname: '{it}Mappa{en}Map',
			CustomImage: {
				ImageURL: '{en}https://example.org/en.png{it}https://example.org/it.png',
				ImageSecondaryURL: '{Unique}https://example.org/back.png'
			}
		});
		expect(pieces[0].pile[0]).toEqual({
			front: { words: 'Map', picture: { file: 'https://example.org/en.png' } },
			back: { picture: { file: BACK } }
		});
	});

	it('counts the cards a full table has no room for, and keeps cards before the rest', () => {
		const card = { Name: 'Card', CardID: 300, CustomDeck: { 3: sheet }, ...at(0, 0) };
		const { pieces, lostCards, leftOut } = lay(
			token('map'),
			...Array.from({ length: MAX_PIECES + 2 }, () => card)
		);
		expect(pieces.every(({ shape }) => shape === 'card')).toBe(true);
		expect([lostCards, leftOut]).toEqual([2, 1]);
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
		const [wide, gone] = pictureCopies(layout.pieces).map(({ link }) => link);
		expect([wide, gone]).toEqual(['https://example.org/wide.png', 'https://example.org/gone.png']);
		const pieces = withPictures(layout.pieces, new Map([[wide, { file: file(1), ratio: 2 }]]));
		expect(pieces[0].pile[0].front.picture).toEqual({ file: file(1) });
		expect(pieces[0].size!.width / pieces[0].size!.height).toBeCloseTo(2);
		// One that couldn't be copied says its name instead, and never the link.
		expect(pieces[1].pile[0].front).toMatchObject({ words: 'gone' });
		expect(JSON.stringify(pieces)).not.toContain('https://');
	});

	it('copies what is in view first, the widest of all, then what is on the most pieces', () => {
		const inBag = ['often', 'rare', 'often'].map((name) => token(name));
		const links = pictureCopies(
			lay(
				token('small'),
				{ Name: 'Bag', Nickname: 'Bag', ContainedObjects: inBag, ...at(5, 5) },
				token('board', 0, 0, at(0, 0, { scaleX: 9, scaleZ: 9 }))
			).pieces
		).map(({ link }) => link.replace(/.*\/|\.png$/g, ''));
		expect(links).toEqual(['board', 'small', 'often', 'rare']);
	});

	it('makes a tile as wide as its picture, and a round one round', () => {
		const tile = (Nickname: string, Type: number) => {
			const { CustomImage } = token(Nickname);
			return token(Nickname, 0, 0, {
				Name: 'Custom_Tile',
				CustomImage: { ...CustomImage, CustomTile: { Type, Stretch: true } }
			});
		};
		const layout = lay(tile('wide', 0), tile('round', 2));
		const room = pictureCopies(layout.pieces).map(
			({ key }) => [key, { file: file(1), ratio: 2 }] as const
		);
		const [wide, round] = withPictures(layout.pieces, new Map(room)).map(({ size }) => size!);
		expect(wide).toEqual({ width: round.width * 2, height: round.height });
		expect(round.width).toBe(round.height);
	});

	it('keeps a 3D piece only its own engine can read, unless it is fixed scenery', () => {
		const model = (Nickname: string, more: object) => ({
			Name: 'Custom_Assetbundle',
			Nickname,
			...at(0, 0),
			...more
		});
		const { pieces, leftOut } = lay(
			model('Day Tracker', { Locked: false }),
			model('Lamp', { Locked: true }),
			model('Tokens', {
				Name: 'Custom_Assetbundle_Bag',
				ContainedObjects: [model('Poison', { Locked: false })]
			})
		);
		const byName = new Map(pieces.map((piece) => [piece.pile[0].front.words, piece]));
		expect([...byName.keys()].sort()).toEqual(['Day Tracker', 'Tokens']);
		expect(byName.get('Day Tracker')!.shape).toBe('token');
		expect(byName.get('Tokens')!.inside).toHaveLength(1);
		expect(leftOut).toBe(0);
	});

	it('makes a card as wide as its picture, and the same for all of one sheet', () => {
		const card = (CardID: number, CustomDeck: object) => ({
			Name: 'CardCustom',
			CardID,
			CustomDeck,
			...at(0, 0)
		});
		const mat = {
			FaceURL: 'https://example.org/mat.png',
			BackURL: BACK,
			NumWidth: 1,
			NumHeight: 1
		};
		const layout = lay(
			card(200, { 2: mat }),
			card(100, { 1: sheet }),
			card(169, { 1: sheet }),
			card(300, { 3: { ...mat, FaceURL: 'https://example.org/gone.png' } })
		);
		// The last card's part of the sheet came out a hair wider than the first one's.
		const room = pictureCopies(layout.pieces).flatMap(({ key, link, part }) =>
			link.includes('gone')
				? []
				: [
						[
							key,
							{ file: file(1), ratio: link === FRONTS ? (part!.column ? 0.71 : 1.05) : 2 }
						] as const
					]
		);
		const sizes = withPictures(layout.pieces, new Map(room)).map(({ size }) => size!);
		const [wide, first, last, gone] = sizes;
		expect(wide.width / wide.height).toBeCloseTo(2);
		expect(first.width / first.height).toBeCloseTo(0.7);
		expect(last).toEqual(first);
		expect(new Set(sizes.map(({ height }) => height)).size).toBe(1);
		// Without its picture it's the shape of any card.
		expect(gone.width / gone.height).toBeCloseTo(2.2 / 3.1);
	});

	it('makes a board as high as its scale says, and as wide as its picture', () => {
		const board = { Name: 'Custom_Board', CustomImage: { ImageURL: FRONTS, WidthScale: 0.5 } };
		const layout = lay({ ...board, ...at(0, 0) });
		expect(layout.pieces[0].size).toMatchObject({ width: 45, height: 90 });
		const [shown] = withPictures(layout.pieces, new Map([[FRONTS, { file: file(1), ratio: 2 }]]));
		expect(shown.size).toEqual({ width: 180, height: 90 });
	});

	it('copies only the parts of a large sheet its cards are on, a few cards to each', () => {
		// Of 10 across and 7 down: two in the first part, and the last card, alone in its corner.
		const layout = lay({
			Name: 'Deck',
			DeckIDs: [100, 111, 169],
			CustomDeck: { 1: sheet },
			...at(0, 0)
		});
		const copies = pictureCopies(layout.pieces);
		const whole = { columns: 10, rows: 7 };
		expect(copies.map(({ link, part }) => [link, part])).toEqual([
			[FRONTS, { ...whole, column: 9, row: 6, across: 1, down: 1 }],
			[BACK, undefined],
			[FRONTS, { ...whole, column: 0, row: 0, across: 3, down: 2 }]
		]);
		const room = new Map(copies.map(({ key }, i) => [key, { file: file(i), ratio: 1 }]));
		const [deck] = withPictures(layout.pieces, room);
		expect(deck.pile.map(({ front }) => front.picture)).toEqual([
			{ file: file(2), square: { columns: 3, rows: 2, at: 0 } },
			{ file: file(2), square: { columns: 3, rows: 2, at: 4 } },
			{ file: file(0) }
		]);
	});

	it('copies a small sheet whole', () => {
		const layout = lay({
			Name: 'Deck',
			DeckIDs: [100, 105],
			CustomDeck: { 1: { ...sheet, NumWidth: 2, NumHeight: 3 } },
			...at(0, 0)
		});
		expect(pictureCopies(layout.pieces)).toContainEqual({ key: FRONTS, link: FRONTS });
	});
});
