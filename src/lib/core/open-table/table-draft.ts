/**
 * A table while it is being made (plan M254): its file (table-file.ts), with a key for each piece
 * so the maker can choose one, and what the maker does to it. Nothing here changes what it is
 * given; each change gives the next table.
 */
import { NEW_CLOCK } from './live-parts.ts';
import type { FileBagItem, FilePiece } from './loaded.ts';
import { PIECE_COLOURS } from './piece-colours.ts';
import {
	canHold,
	MAX_PIECE_LENGTH,
	MAX_PILE,
	onTable,
	PIECE_SIZE,
	shownPiece,
	TABLE_SIZE,
	type FacePicture,
	type Piece,
	type PieceFace,
	type PieceShape,
	type PieceSides,
	type ShownPiece,
	type Size
} from './pieces.ts';
import type { TableContents } from './table-file.ts';
import { sizeIn } from './table-pictures.ts';

/**
 * A piece of it, by a key that lasts as long as it is being made. Keys count up, so the pieces
 * can be listed in the order they came whichever of them lies on top.
 */
export type DraftPiece = FilePiece & { key: string };
export type DraftTable = Omit<TableContents, 'pieces'> & { pieces: DraftPiece[] };

export const EMPTY_TABLE: Readonly<TableContents> = { size: TABLE_SIZE, pieces: [] };

/** What is in a file, to work on. */
export const draftOf = (table: TableContents): DraftTable => ({
	...table,
	pieces: table.pieces.map((piece, at) => ({ ...piece, key: String(at + 1) }))
});

/** The draft as a file has it. */
export const contentsOf = (table: DraftTable): TableContents => ({
	...table,
	pieces: table.pieces.map(({ key: _key, ...piece }) => {
		void _key;
		return piece;
	})
});

const nextKey = ({ pieces }: DraftTable): string =>
	String(Math.max(0, ...pieces.map(({ key }) => Number(key))) + 1);

/** The pieces in the order they came. */
export const inOrder = ({ pieces }: DraftTable): DraftPiece[] =>
	pieces.toSorted((a, b) => Number(a.key) - Number(b.key));

/** How tall a piece without a height is: its picture's own shape, where that is known. */
export type PictureRatio = (link: string) => number | undefined;

/** A piece's size on the table, one left to its picture as that makes it, as in a room. */
export function draftSize(
	{ shape, size, pile }: Pick<FilePiece, 'shape' | 'size' | 'pile'>,
	ratio: PictureRatio
): Size {
	if (!size) return PIECE_SIZE[shape];
	const { picture } = pile[0].front;
	const usual = PIECE_SIZE[shape].width / PIECE_SIZE[shape].height;
	return sizeIn(size, picture && pictureRatio(picture, ratio), usual);
}

/** The pieces as the table draws them, from the bottom up. */
export const shownDraft = ({ pieces }: DraftTable, ratio: PictureRatio): ShownPiece[] =>
	pieces.map((piece, at) =>
		shownPiece({
			...(piece as Omit<Piece, 'id' | 'z'>),
			...(piece.size ? { size: draftSize(piece, ratio) } : {}),
			id: piece.key,
			z: at + 1
		})
	);

const plain = (colour: string): PieceFace => ({ colour });
const NEW_COLOUR: Readonly<Record<PieceShape, string>> = {
	card: PIECE_COLOURS[7].colour,
	token: PIECE_COLOURS[2].colour,
	board: PIECE_COLOURS[3].colour,
	bag: PIECE_COLOURS[1].colour,
	die: PIECE_COLOURS[7].colour,
	counter: PIECE_COLOURS[8].colour,
	clock: PIECE_COLOURS[8].colour,
	tray: PIECE_COLOURS[3].colour
};

/** What a new piece of this shape is; a deck starts with one card to write on. */
function newPiece(shape: PieceShape, ref: string): Omit<FilePiece, 'x' | 'y'> {
	const front = plain(NEW_COLOUR[shape]);
	return {
		shape,
		turn: 0,
		pile: [{ front, back: shape === 'card' ? {} : front, ...(canHold(shape) ? { ref } : {}) }],
		...(shape === 'card' ? { down: true, shuffled: true } : {}),
		...(shape === 'board' ? { locked: true } : {}),
		...(shape === 'bag' ? { inside: [] } : {}),
		...(shape === 'die' ? { die: { sides: 6, up: 5 } } : {}),
		...(shape === 'counter' ? { counter: 0 } : {}),
		...(shape === 'clock' ? { clock: NEW_CLOCK } : {})
	};
}

/** Whether these two would lie on each other. */
const overlap = (a: { x: number; y: number } & Size, b: { x: number; y: number } & Size) =>
	Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2;

/** Left clear around a new piece, so two beside each other can each be picked up. */
const GAP = 3;

/** Where a piece this big covers no other, nearest `middle`; there when no place is free. */
export function freePlace(
	{ width, height }: Size,
	pieces: readonly FilePiece[],
	table: Size,
	middle = { x: table.width / 2, y: table.height / 2 }
): { x: number; y: number } {
	const taken = pieces.map((piece) => ({ ...piece, ...draftSize(piece, () => undefined) }));
	const clear = { width: width + 2 * GAP, height: height + 2 * GAP };
	const step = 4;
	let best = { x: middle.x, y: middle.y, away: Infinity };
	for (let x = width / 2 + 1; x <= table.width - width / 2 - 1; x += step)
		for (let y = height / 2 + 1; y <= table.height - height / 2 - 1; y += step) {
			const away = Math.hypot(x - middle.x, y - middle.y);
			if (away < best.away && !taken.some((other) => overlap({ x, y, ...clear }, other)))
				best = { x, y, away };
		}
	return onTable(best.x, best.y, table);
}

/** A change that puts another piece on the table, and that piece's key. */
export interface Added {
	table: DraftTable;
	key: string;
}

/** The table with a new piece where there is room for it: of a shape, or a deck of `cards`. */
export function withNewPiece(
	table: DraftTable,
	shape: PieceShape,
	ref: string,
	cards?: PieceSides[]
): Added {
	const key = nextKey(table);
	const place = freePlace(PIECE_SIZE[shape], table.pieces, table.size);
	const piece = { ...newPiece(shape, ref), ...(cards ? { pile: cards } : {}), ...place, key };
	return { table: { ...table, pieces: [...table.pieces, piece] }, key };
}

export const withoutPiece = (table: DraftTable, key: string): DraftTable => ({
	...table,
	pieces: table.pieces.filter((piece) => piece.key !== key)
});

/** The table with this piece changed; what is set to undefined is left out of it. */
export function withPiece(
	table: DraftTable,
	key: string,
	change: Partial<DraftPiece> | ((piece: DraftPiece) => DraftPiece)
): DraftTable {
	const changed = (piece: DraftPiece): DraftPiece => {
		if (typeof change === 'function') return change(piece);
		const next = Object.entries({ ...piece, ...change }).filter(([, v]) => v !== undefined);
		return Object.fromEntries(next) as unknown as DraftPiece;
	};
	return {
		...table,
		pieces: table.pieces.map((piece) => (piece.key === key ? changed(piece) : piece))
	};
}

/** The table with a piece put down here, on top of the rest. */
export function withMoved(table: DraftTable, key: string, x: number, y: number): DraftTable {
	const piece = table.pieces.find((one) => one.key === key);
	if (!piece) return table;
	const rest = table.pieces.filter((one) => one !== piece);
	return { ...table, pieces: [...rest, { ...piece, ...onTable(x, y, table.size) }] };
}

/** The table with a piece let go over another: in that bag, or on that pile. */
export function withPutOn(table: DraftTable, key: string, onto: string): DraftTable {
	const piece = table.pieces.find((one) => one.key === key);
	const under = table.pieces.find((one) => one.key === onto);
	if (!piece || !under || piece.shape === 'bag') return table;
	const { shape, pile, down, size, square, die, counter, clock, ref } = piece;
	const item: FileBagItem = {
		shape,
		pile,
		...(down ? { down } : {}),
		...(size ? { size } : {}),
		...(square ? { square } : {}),
		...(die ? { die } : {}),
		...(counter === undefined ? {} : { counter }),
		...(clock ? { clock } : {}),
		...(ref ? { ref } : {})
	};
	return withPiece(withoutPiece(table, key), onto, {
		...(under.shape === 'bag'
			? { inside: [...(under.inside ?? []), item] }
			: { pile: [...under.pile, ...pile] })
	});
}

/** The table with another of this piece, beside it where there is room. */
export function withCopy(table: DraftTable, piece: DraftPiece): Added {
	const key = nextKey(table);
	const size = draftSize(piece, () => undefined);
	const place = freePlace(size, table.pieces, table.size, piece);
	return { table: { ...table, pieces: [...table.pieces, { ...piece, ...place, key }] }, key };
}

/** The table at another size, every piece still on it. */
export const withSize = (table: DraftTable, size: Size): DraftTable => ({
	...table,
	size,
	pieces: table.pieces.map((piece) => ({ ...piece, ...onTable(piece.x, piece.y, size) }))
});

/** One card of a deck or one thing in a bag, however many of it there are. */
export interface PieceKind {
	/** Stays the same while it is written, so the one being edited stays chosen. */
	id: string;
	sides: PieceSides;
	copies: number;
	/** What it is, in a bag. */
	item?: FileBagItem;
}

type Holder = Pick<FilePiece, 'shape' | 'pile' | 'inside'>;
type Held = Pick<PieceKind, 'sides' | 'item'>;

const heldBy = ({ shape, pile, inside = [] }: Holder): Held[] =>
	shape === 'bag'
		? inside.map((item) => ({ item, sides: item.pile[0] }))
		: pile.map((sides) => ({ sides }));

/** What a deck or a bag holds, each once, in the order the first of each comes. */
export function kindsIn(holder: Holder): PieceKind[] {
	const kinds = new Map<string, PieceKind & { whole: string }>();
	for (const held of heldBy(holder)) {
		const whole = JSON.stringify(held);
		let id = held.sides.ref || whole;
		// Two cards of an opened file can have one name and still be different cards.
		if (kinds.has(id) && kinds.get(id)!.whole !== whole) id = whole;
		const same = kinds.get(id);
		if (same) same.copies++;
		else kinds.set(id, { ...held, id, copies: 1, whole });
	}
	return [...kinds.values()].map(({ whole: _whole, ...kind }) => {
		void _whole;
		return kind;
	});
}

/** What these make the deck or the bag hold, the copies of each together. */
function holding({ shape }: Holder, kinds: readonly PieceKind[]): Partial<FilePiece> {
	const all = kinds.flatMap((kind) => Array.from({ length: kind.copies }, () => kind));
	return shape === 'bag'
		? {
				inside: all.map(({ item, sides }) => ({
					...(item ?? { shape: 'token' as const }),
					pile: [sides, ...(item?.pile.slice(1) ?? [])]
				}))
			}
		: { pile: all.map(({ sides }) => sides) };
}

/** How many it holds, and how many copies of one of them it has room for. */
export const heldCount = (holder: Holder): number => heldBy(holder).length;
export const mostCopies = (holder: Holder, { copies }: PieceKind): number =>
	Math.max(Math.min(MAX_PILE - heldCount(holder) + copies, MAX_KIND_COPIES), copies);
/** More than any game has of one card, in a list that can still be picked from. */
const MAX_KIND_COPIES = 100;

/** Whether one that changed since `before` has more on its cards than the room takes of a piece. */
export const overfull = (before: DraftTable, after: DraftTable): boolean =>
	after.pieces.some(
		(piece) => !before.pieces.includes(piece) && JSON.stringify(piece).length > MAX_PIECE_LENGTH
	);

/**
 * The deck or the bag with one of them changed, or taken out when `next` is none. A deck keeps
 * its last card, as a piece is always something.
 */
export function withKind<T extends Holder>(
	holder: T,
	id: string,
	next: Partial<Pick<PieceKind, 'sides' | 'copies' | 'item'>> | undefined
): T {
	const kinds = kindsIn(holder).flatMap((kind) =>
		kind.id !== id ? [kind] : next ? [{ ...kind, ...next }] : []
	);
	return kinds.length || holder.shape === 'bag' ? { ...holder, ...holding(holder, kinds) } : holder;
}

/**
 * With one more, blank in the colour of the last one and with its back; a bag gets a token.
 * `front` is what is on it, if anything is.
 */
export function withNewKind<T extends Holder>(holder: T, ref: string, front?: PieceFace): T {
	const last = heldBy(holder).at(-1)?.sides;
	const shape = holder.shape === 'bag' ? 'token' : holder.shape;
	const blank = plain(last?.front.colour ?? NEW_COLOUR[shape]);
	const back = last?.back ?? (shape === 'card' ? {} : blank);
	const sides = { front: { ...blank, ...front }, back, ref };
	return { ...holder, ...holding(holder, [...kindsIn(holder), { id: ref, sides, copies: 1 }]) };
}

/**
 * With a new one for each of these, as many as there is room for. They take the place of a new
 * deck's one blank card.
 */
export function withFronts<T extends Holder>(
	holder: T,
	fronts: readonly PieceFace[],
	newRef: () => string
): T {
	const [only, ...more] = kindsIn(holder);
	const blank = only && !more.length && only.copies === 1 && isBlank(only.sides.front);
	const room = MAX_PILE - heldCount(holder) + (blank ? 1 : 0);
	const added = fronts.slice(0, room).map((front) => ({ ref: newRef(), front }));
	if (!added.length) return holder;
	const filled = added.reduce((all, { ref, front }) => withNewKind(all, ref, front), holder);
	return blank ? withKind(filled, only.id, undefined) : filled;
}

/** A picture's width over its height, or that of its square of a sheet. */
export const pictureRatio = (
	{ file, square }: FacePicture,
	ratio: PictureRatio
): number | undefined => {
	const whole = ratio(file);
	return whole && square ? (whole * square.rows) / square.columns : whole;
};

/** The same back on every card of a deck. */
export const withBack = (pile: readonly PieceSides[], back: PieceFace): PieceSides[] =>
	pile.map((sides) => ({ ...sides, back }));

/** Whether a side has anything on it to read or see. */
const isBlank = ({ words, picture }: PieceFace): boolean => !words && !picture;

/** What is still to do on a table: in the way of keeping it (`no-pieces`), or worth a look. */
export interface DraftProblem {
	what: 'no-name' | 'no-pieces' | 'blank';
	/** The piece it is about, and how many of its cards. */
	key?: string;
	count?: number;
}

export const draftProblems = (name: string, pieces: readonly DraftPiece[]): DraftProblem[] => [
	...(name.trim() ? [] : [{ what: 'no-name' as const }]),
	...(pieces.length ? [] : [{ what: 'no-pieces' as const }]),
	...pieces.flatMap((piece): DraftProblem[] => {
		if (piece.shape !== 'card') return [];
		const count = kindsIn(piece).filter(({ sides }) => isBlank(sides.front)).length;
		return count ? [{ what: 'blank', key: piece.key, count }] : [];
	})
];
