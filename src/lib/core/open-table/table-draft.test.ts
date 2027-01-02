import { PIECE_COLOURS } from './piece-colours.ts';
import { describe, expect, it } from 'vitest';
import {
	reshaped,
	sizeFor,
	sizeIdOf,
	sizesFor,
	TABLE_SIZES,
	tableSizeIdOf
} from './piece-sizes.ts';
import {
	MAX_PILE,
	MAX_TABLE_SIZE,
	PIECE_SHAPES,
	PIECE_SIZE,
	TABLE_SIZE,
	type PieceShape,
	type Size
} from './pieces.ts';
import {
	contentsOf,
	draftOf,
	draftProblems,
	draftSize,
	EMPTY_TABLE,
	inOrder,
	kindsIn,
	mostCopies,
	pictureRatio,
	shownDraft,
	withCopy,
	withFronts,
	withKind,
	withMoved,
	withNewKind,
	withNewPiece,
	withPiece,
	withPutOn,
	withSize,
	withoutPiece,
	type DraftTable
} from './table-draft.ts';
import { readContents } from './table-file.ts';

const noRatio = () => undefined;
/** One of each, by its shape's place in the list, from '1'. */
const withAll = (): DraftTable =>
	PIECE_SHAPES.reduce(
		(table, shape) => withNewPiece(table, shape, shape).table,
		// A board and a dice tray together are as wide as the usual table.
		draftOf({ ...EMPTY_TABLE, size: { width: 240, height: 150 } })
	);
const keyOf = (shape: PieceShape) => String(PIECE_SHAPES.indexOf(shape) + 1);
const find = (table: DraftTable, key: string) => table.pieces.find((piece) => piece.key === key)!;

describe('a table being made', () => {
	it('has every kind of piece, none of them on another, and reads back as a file', () => {
		const table = withAll();
		const boxes = table.pieces.map(({ x, y, shape }) => ({ x, y, ...PIECE_SIZE[shape] }));
		for (const [at, a] of boxes.entries())
			for (const b of boxes.slice(at + 1))
				expect(
					Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
						Math.abs(a.y - b.y) >= (a.height + b.height) / 2
				).toBe(true);
		const read = readContents(JSON.parse(JSON.stringify(contentsOf(table))));
		expect(read).toEqual(contentsOf(table));
		expect(draftOf(read!)).toEqual(table);
	});

	it('puts a moved piece on top, inside the edge, and lists it where it was', () => {
		const table = withAll();
		const moved = withMoved(table, keyOf('token'), -20, 30);
		expect(moved.pieces.at(-1)).toMatchObject({ key: keyOf('token'), x: 0, y: 30 });
		expect(inOrder(moved).map(({ shape }) => shape)).toEqual([...PIECE_SHAPES]);
		expect(table.pieces.at(-1)?.shape).toBe('clock');
		expect(withoutPiece(moved, keyOf('token')).pieces).toHaveLength(PIECE_SHAPES.length - 1);
	});

	it('leaves out of a piece what is taken from it', () => {
		const table = withPiece(withAll(), keyOf('card'), { name: 'Shops', down: undefined });
		const deck = find(table, keyOf('card'));
		expect(deck).toMatchObject({ name: 'Shops', shuffled: true });
		expect(deck).not.toHaveProperty('down');
	});

	it('is drawn with the side that is up, as tall as its picture makes it', () => {
		const table = withPiece(withAll(), keyOf('board'), (piece) => ({
			...piece,
			size: { width: 40 },
			pile: [{ front: { picture: { file: 'https://example.org/a.png' } }, back: {} }]
		}));
		const board = find(table, keyOf('board'));
		expect(draftSize(board, () => 2)).toEqual({ width: 40, height: 20 });
		expect(draftSize(board, noRatio)).toEqual({ width: 40, height: 40 / 1.5 });
		const wide = { ...board, size: { width: 80, height: 112, widens: 112 } };
		expect(draftSize(wide, () => 2)).toEqual({ width: 224, height: 112 });
		expect(draftSize(wide, noRatio)).toEqual({ width: 80, height: 112 });
		const shown = shownDraft(table, () => 2).find(({ id }) => id === keyOf('card'));
		expect(shown).toMatchObject({ down: true, face: {}, count: 1 });
		expect(shown).not.toHaveProperty('pile');
	});

	it('says what is still to do', () => {
		expect(draftProblems('', [])).toEqual([{ what: 'no-name' }, { what: 'no-pieces' }]);
		expect(draftProblems('Inn', withAll().pieces)).toEqual([
			{ what: 'blank', key: keyOf('card'), count: 1 }
		]);
	});

	it('puts a piece let go over a bag in it, and one on a pile on top', () => {
		const { table, key } = withNewPiece(withAll(), 'token', 'other');
		const piled = withPutOn(table, key, keyOf('token'));
		expect(find(piled, keyOf('token')).pile).toHaveLength(2);
		const bagged = withPutOn(piled, keyOf('token'), keyOf('bag'));
		const bag = find(bagged, keyOf('bag'));
		expect(bag.inside).toMatchObject([{ shape: 'token', pile: [{}, {}] }]);
		expect(bag.inside![0]).not.toHaveProperty('x');
		expect(bagged.pieces).toHaveLength(PIECE_SHAPES.length - 1);
	});

	it('copies a piece beside it, and keeps every piece on a smaller table', () => {
		const { table, key } = withCopy(withAll(), find(withAll(), keyOf('die')));
		const [die, copy] = [find(table, keyOf('die')), find(table, key)];
		expect(copy.die).toEqual(die.die);
		expect(Math.hypot(copy.x - die.x, copy.y - die.y)).toBeGreaterThan(6);
		const far = withMoved(withSize(table, TABLE_SIZES.huge), key, 400, 250);
		expect(find(withSize(far, TABLE_SIZE), key)).toMatchObject({ x: 160, y: 100 });
	});
});

describe('what a deck or a bag holds', () => {
	const card = (words: string, ref?: string) => ({
		front: { words },
		back: {},
		...(ref ? { ref } : {})
	});
	const deck = (...pile: ReturnType<typeof card>[]) => ({ shape: 'card' as const, pile });

	it('is listed once each, with how many copies there are', () => {
		const held = deck(card('Bank', 'a'), card('Hotel', 'b'), card('Bank', 'a'));
		expect(kindsIn(held).map(({ id, copies }) => [id, copies])).toEqual([
			['a', 2],
			['b', 1]
		]);
		// From a file that names none, or names two cards the same.
		expect(kindsIn(deck(card('Bank'), card('Bank')))).toMatchObject([{ copies: 2 }]);
		expect(kindsIn(deck(card('Bank', 'a'), card('Hotel', 'a')))).toHaveLength(2);
	});

	it('changes together, and keeps its id while it is written', () => {
		const held = deck(card('Bank', 'a'), card('Bank', 'a'), card('Hotel', 'b'));
		const next = withKind(held, 'a', { sides: card('Bakery', 'a') });
		expect(next.pile.map(({ front }) => front.words)).toEqual(['Bakery', 'Bakery', 'Hotel']);
		expect(withKind(next, 'a', { copies: 1 }).pile).toHaveLength(2);
		const last = withKind(next, 'a', undefined);
		expect(last.pile).toEqual([card('Hotel', 'b')]);
		expect(withKind(last, 'b', undefined)).toBe(last);
		expect(mostCopies(held, kindsIn(held)[0])).toBe(100);
	});

	it('gets a new one with the same back', () => {
		const side = {
			front: { colour: PIECE_COLOURS[0].colour },
			back: { colour: PIECE_COLOURS[1].colour },
			ref: 'a'
		};
		const held = withNewKind({ shape: 'card' as const, pile: [side] }, 'b');
		expect(held.pile.at(-1)).toEqual({ ...side, ref: 'b' });
	});

	it('is tokens in a new bag, which can be emptied', () => {
		const bag = withAll().pieces.find(({ shape }) => shape === 'bag')!;
		const full = withKind(withNewKind(bag, 'gold'), 'gold', { copies: 20 });
		expect(full.inside).toHaveLength(20);
		expect(kindsIn(full)).toMatchObject([{ id: 'gold', copies: 20, item: { shape: 'token' } }]);
		expect(withKind(full, 'gold', undefined).inside).toEqual([]);
	});
});

describe('the sizes to pick from', () => {
	it('know which one a piece has', () => {
		const at = (size?: { width: number; height?: number }) =>
			sizeIdOf({ shape: 'card', size }, TABLE_SIZE);
		expect(at()).toBe('medium');
		for (const [id, size] of Object.entries(sizesFor('card', TABLE_SIZE)))
			expect(at(size)).toBe(id);
		expect(at({ width: 10 })).toBeUndefined();
		expect(tableSizeIdOf({ width: 161, height: 100 })).toBeUndefined();
		for (const [id, size] of Object.entries(TABLE_SIZES)) {
			expect(tableSizeIdOf(size)).toBe(id);
			expect(size.width).toBeLessThanOrEqual(MAX_TABLE_SIZE.width);
		}
	});
});

describe('pictures on a table being made', () => {
	const fronts = (count: number) =>
		Array.from({ length: count }, (_, at) => ({
			picture: { file: `https://a.example/${at}.png` }
		}));
	let refs = 0;
	const newRef = () => `ref${++refs}`;

	it('makes a card of each, in place of a new deck’s blank one', () => {
		const { table } = withNewPiece(draftOf(EMPTY_TABLE), 'card', 'blank');
		const deck = withFronts(table.pieces[0], fronts(3), newRef);
		expect(deck.pile.map(({ front }) => front.picture?.file)).toEqual(
			fronts(3).map(({ picture }) => picture.file)
		);
		const more = withFronts(deck, fronts(MAX_PILE + 20), newRef);
		expect(more.pile).toHaveLength(MAX_PILE);
		expect(withFronts(more, fronts(1), newRef)).toBe(more);
	});

	it('gives a piece its picture’s shape and keeps how large it is', () => {
		const card: { shape: 'card'; size?: Size } = { shape: 'card' };
		const wide = reshaped(card, TABLE_SIZE, undefined, 7 / 5);
		const usual = PIECE_SIZE.card;
		expect(wide.size?.width).toBeCloseTo(usual.height, 1);
		expect(sizeIdOf(wide, TABLE_SIZE, 7 / 5)).toBe('medium');
		const large = { ...wide, size: sizeFor('card', TABLE_SIZE, 'large', 7 / 5) };
		const upright = reshaped(large, TABLE_SIZE, 7 / 5, undefined);
		expect(upright.size).toEqual(sizesFor('card', TABLE_SIZE).large);
		expect(reshaped(wide, TABLE_SIZE, 7 / 5, usual.width / usual.height).size).toBeUndefined();
	});

	it('knows the shape of one card of a sheet', () => {
		const square = { columns: 10, rows: 7, at: 3 };
		expect(pictureRatio({ file: 'sheet', square }, () => 1)).toBeCloseTo(0.7);
		expect(pictureRatio({ file: 'sheet', square }, () => undefined)).toBeUndefined();
	});
});

it('keeps how many a deck deals at the start, where that is a number it can be', () => {
	const { table, key } = withNewPiece(draftOf(EMPTY_TABLE), 'card', 'one');
	const read = (deal: number) =>
		readContents(contentsOf(withPiece(table, key, { deal })))?.pieces[0].deal;
	expect([read(5), read(0), read(21)]).toEqual([5, undefined, undefined]);
});
