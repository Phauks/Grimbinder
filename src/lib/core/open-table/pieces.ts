/**
 * The open table (plan M204): cards, tokens and boards the people in a room move by hand, with no
 * rules of the app's own, for a game the app doesn't play and for a Tabletop Simulator table. A
 * piece is a pile of one or more, so a deck is a card with more cards in it. The room server holds
 * the table and sends each device only the side that is up (`shownPiece`).
 */

/** How big the table is, in its own units; a place on it is a piece's middle. */
export const TABLE_SIZE = { width: 160, height: 100 } as const;

export const PIECE_SHAPES = ['card', 'token', 'board'] as const;
export type PieceShape = (typeof PIECE_SHAPES)[number];

/** Each shape's size on the table, in its units. */
export const PIECE_SIZE: Readonly<Record<PieceShape, { width: number; height: number }>> = {
	card: { width: 10, height: 14 },
	token: { width: 9, height: 9 },
	board: { width: 60, height: 40 }
};

export const MAX_PIECES = 400;
/** The most a pile holds. */
export const MAX_PILE = 200;
/** The most of one piece added at once. */
export const MAX_COPIES = 20;
export const MAX_WORDS = 40;

/** A side of a piece: its words, on its colour (`#rrggbb`); no colour is a card's plain back. */
export interface PieceFace {
	words?: string;
	colour?: string;
}

/** One card, token or board: what is on each side of it. */
export interface PieceSides {
	front: PieceFace;
	back: PieceFace;
}

export interface Piece {
	id: string;
	shape: PieceShape;
	x: number;
	y: number;
	/** Pieces are drawn in this order, boards always under the rest. */
	z: number;
	/** Quarter turns clockwise, 0 to 3. */
	turn: number;
	/** Its backs are up. */
	down?: true;
	/** It stays where it is until it is unlocked. */
	locked?: true;
	/** What is in the pile, from the bottom up; the last is on top. */
	pile: PieceSides[];
}

/** A piece as every device at the table sees it: the side that is up, and how many are under it. */
export interface ShownPiece extends Omit<Piece, 'pile'> {
	count: number;
	face: PieceFace;
}

const topOf = (piece: Piece): PieceSides => piece.pile[piece.pile.length - 1];

/** The side of the top piece that everyone can see. */
export const faceUp = (piece: Piece): PieceFace =>
	piece.down ? topOf(piece).back : topOf(piece).front;

/** An allow-list, so nothing under the side that is up ever reaches a device. */
export function shownPiece(piece: Piece): ShownPiece {
	const { id, shape, x, y, z, turn, down, locked, pile } = piece;
	return {
		id,
		shape,
		x,
		y,
		z,
		turn,
		...(down ? { down } : {}),
		...(locked ? { locked } : {}),
		count: pile.length,
		face: faceUp(piece)
	};
}

/** Whether dropping `piece` on `onto` makes one pile of them. */
export function canStack(
	piece: Pick<ShownPiece, 'id' | 'shape' | 'count'>,
	onto: Pick<ShownPiece, 'id' | 'shape' | 'count'>
): boolean {
	return (
		piece.id !== onto.id &&
		piece.shape === onto.shape &&
		piece.shape !== 'board' &&
		piece.count + onto.count <= MAX_PILE
	);
}

/** The order pieces are drawn in, from the bottom up. */
export const drawnOrder = (
	a: Pick<ShownPiece, 'shape' | 'z'>,
	b: Pick<ShownPiece, 'shape' | 'z'>
): number => Number(b.shape === 'board') - Number(a.shape === 'board') || a.z - b.z;

/** The piece a dropped one lands on: the topmost it can join whose middle is under it. */
export function pileUnder(
	piece: Pick<ShownPiece, 'id' | 'shape' | 'count'>,
	at: { x: number; y: number },
	pieces: Iterable<ShownPiece>
): ShownPiece | undefined {
	const { width, height } = PIECE_SIZE[piece.shape];
	return [...pieces]
		.filter(
			(other) =>
				canStack(piece, other) &&
				Math.abs(other.x - at.x) < width / 2 &&
				Math.abs(other.y - at.y) < height / 2
		)
		.sort(drawnOrder)
		.at(-1);
}

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/** A place on the table, to a tenth of a unit, so a move is a short message. */
export function onTable(x: number, y: number): { x: number; y: number } {
	const round = (value: number) => Math.round(value * 10) / 10;
	return { x: round(clamp(x, TABLE_SIZE.width)), y: round(clamp(y, TABLE_SIZE.height)) };
}
