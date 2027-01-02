/**
 * Which piles of the open table go together, read from the table itself: a discard pile is the one
 * of the draw pile nearest to it, so no game has to be set up (plan M257).
 */
import { sortedPlaces, type PileJob } from './pile-use.ts';
import {
	onTable,
	sizeOfPiece,
	type Piece,
	type PieceShape,
	type ShownPiece,
	type Size
} from './pieces.ts';

/** The place in the pile of the card someone saw as number `at`; none when there is no such one. */
export const placeSeen = (piece: Piece, at: number, order: boolean): number | undefined =>
	order || piece.shape === 'bag' ? at : sortedPlaces(piece.pile)[at]?.at(-1);

/* Which piles go together. */

type Lying = Pick<Piece, 'id' | 'shape' | 'x' | 'y' | 'use'>;

const apart = (a: Lying, b: Lying) => Math.hypot(a.x - b.x, a.y - b.y);
const nearest = <T extends Lying>(to: Lying, pieces: readonly T[]): T | undefined =>
	pieces.toSorted((a, b) => apart(a, to) - apart(b, to))[0];

const held = (piece: object): boolean => 'holder' in piece && piece.holder !== undefined;
/** The piles for this on the table, of this shape. */
const pilesFor = <T extends Lying>(as: PileJob, shape: PieceShape, pieces: Iterable<T>): T[] =>
	[...pieces].filter((p) => p.use?.as === as && p.shape === shape && !held(p));

/** The draw pile a discard pile's cards go back to: the nearest of the same person, or anyone's. */
export function drawPileOf<T extends Lying>(pile: Lying, pieces: Iterable<T>): T | undefined {
	const draws = pilesFor('draw', pile.shape, pieces);
	const same = draws.filter((draw) => draw.use?.whose === pile.use?.whose);
	return (
		nearest(pile, same) ??
		nearest(
			pile,
			draws.filter((draw) => !draw.use?.whose)
		)
	);
}

/** The pile of this kind that goes with this draw pile; none when it has none yet. */
export function pileWith<T extends Lying>(
	as: Exclude<PileJob, 'draw'>,
	deck: Lying,
	pieces: readonly T[]
): T | undefined {
	return nearest(
		deck,
		pilesFor(as, deck.shape, pieces).filter((pile) => {
			const its = drawPileOf(pile, pieces);
			return its ? its.id === deck.id : !pile.use?.whose || pile.use.whose === deck.use?.whose;
		})
	);
}

type Deck = Lying & Pick<ShownPiece, 'down' | 'count'>;
/** A pile cards are drawn from, whether or not anyone said so: it lies face down. */
const isDeck = ({ use, down, count }: Deck) => (use ? use.as === 'draw' : !!down && count > 1);

/** A card on its way to a pile. */
interface Going<T> {
	shape: PieceShape;
	/** How it looks from behind, where that is known. */
	back?: string;
	/** Whose hand it is in, or who moves it. */
	member: string | undefined;
	/** What it comes out of, when it isn't on its own. */
	from?: T;
}

/**
 * The draw pile a card goes with: the one it comes out of, or that goes with the pile it comes out
 * of; else one of this person's or everyone's, sooner one whose cards have the same back. `backOf`
 * is how a pile's own cards look from behind.
 */
export function deckFor<T extends Deck>(
	{ shape, back, member, from }: Going<T>,
	pieces: readonly T[],
	backOf: (piece: T) => string | undefined = () => undefined
): T | undefined {
	if (from?.use) return from.use.as === 'draw' ? from : drawPileOf(from, pieces);
	const pile = from && from.shape !== 'bag' ? from : undefined;
	if (pile?.down) return pile;
	const rank = (piece: T): number => {
		const its = back === undefined ? undefined : backOf(piece);
		const other = its === undefined ? 1 : its === back ? 0 : 2;
		return other * 4 + (piece.use ? 0 : 2) + (piece.use?.whose ? 0 : 1);
	};
	const decks = pieces.filter(
		(piece) =>
			piece.shape === shape &&
			!held(piece) &&
			isDeck(piece) &&
			(!piece.use?.whose || piece.use.whose === member)
	);
	return decks.toSorted((a, b) => rank(a) - rank(b))[0] ?? pile;
}

/** From middle to middle of two piles side by side, of their width: room for a pile's count. */
const APART = 1.2;

/** A free place beside a piece for one as big: on its right, its left, under it or over it. */
export function freeBeside(
	piece: Piece,
	pieces: Iterable<Piece>,
	table: Size
): { x: number; y: number } {
	const lying = (p: Piece) => {
		const { width, height } = sizeOfPiece(p);
		return p.turn % 2 ? { width: height, height: width } : { width, height };
	};
	const own = lying(piece);
	const others = [...pieces].filter((p) => p.shape !== 'board' && !held(p));
	const free = ({ x, y }: { x: number; y: number }) =>
		others.every((p) => {
			const { width, height } = lying(p);
			return (
				Math.abs(p.x - x) >= (width + own.width) / 2 ||
				Math.abs(p.y - y) >= (height + own.height) / 2
			);
		});
	const sides = [...[1, 2, -1, -2, 3, -3].map((n) => [n, 0]), ...[1, -1, 2, -2].map((n) => [0, n])];
	const places = sides
		.map(([across, along]) => ({
			x: piece.x + across * own.width * APART,
			y: piece.y + along * own.height * APART
		}))
		.filter(
			({ x, y }) =>
				x >= own.width / 2 &&
				y >= own.height / 2 &&
				x <= table.width - own.width / 2 &&
				y <= table.height - own.height / 2
		);
	const { x, y } = places.find(free) ?? places[0] ?? piece;
	return onTable(x, y, table);
}
