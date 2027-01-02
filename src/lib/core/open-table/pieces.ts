/**
 * The open table (plan M204): cards, tokens and boards the people in a room move by hand, with no
 * rules of the app's own, for a game the app doesn't play and for a Tabletop Simulator table. A
 * piece is a pile of one or more, so a deck is a card with more cards in it, a bag holds pieces
 * of any kind, and a piece in someone's hand is theirs alone to see. The room server holds the
 * table and sends each device only the side that is up (`shownPiece`) and its own hand.
 */
import type { LiveParts } from './live-parts.ts';

export interface Size {
	width: number;
	height: number;
}

/** How big a table is, in its own units; a place on it is a piece's middle. */
export const TABLE_SIZE: Readonly<Size> = { width: 160, height: 100 };
/** One opened from a file is as big as its pieces need, up to this. */
export const MAX_TABLE_SIZE: Readonly<Size> = { width: 2100, height: 2100 };

export const PIECE_SHAPES = [
	'card',
	'token',
	'board',
	'bag',
	'die',
	'tray',
	'counter',
	'clock'
] as const;
export type PieceShape = (typeof PIECE_SHAPES)[number];

/** Each shape's size on the table, in its units. */
export const PIECE_SIZE: Readonly<Record<PieceShape, Size>> = {
	card: { width: 10, height: 14 },
	token: { width: 9, height: 9 },
	board: { width: 60, height: 40 },
	bag: { width: 12, height: 12 },
	die: { width: 7, height: 7 },
	tray: { width: 60, height: 42 },
	counter: { width: 18, height: 9 },
	clock: { width: 18, height: 9 }
};

/** How wide the sides of a dice tray are. */
export const TRAY_RIM = 2;

/**
 * On the table and in hands. With 1,000 a slow phone still moves and zooms the table (Chromium at a
 * quarter of its speed, 2027-01-01: about 20 ms of work for each picture).
 */
export const MAX_PIECES = 1000;
/** The most a pile holds, and the most pieces in a bag. */
export const MAX_PILE = 1000;
/** Every card in every deck and bag of a table opened from a file; the most one had is 16,874. */
export const MAX_SIDES = 20_000;
/**
 * The most sides (`facesOf`) one piece has with all that is in it. It is stored whole, and a line
 * of the log that undoes putting one on another holds two, in the 2 MB a room keeps as one value
 * (https://developers.cloudflare.com/durable-objects/platform/limits/).
 */
export const MAX_FACES = 3_400;
/** The same as JSON, for cards with a lot written about them. */
export const MAX_PIECE_LENGTH = 900_000;
/** The most of one piece added at once. */
export const MAX_COPIES = 20;
/** The most each person is dealt at the start. */
export const MAX_DEAL = 20;
export const MAX_WORDS = 40;
/** Of a piece that came in a file: its name, and what its maker wrote about it. */
export const MAX_NAME_WORDS = 80;
export const MAX_ABOUT = 600;

/**
 * The most squares a sheet in the room has. The picture check looks at a picture shrunk to 224
 * pixels a side (worker/picture-check/shrink.ts), so on a larger sheet it couldn't make out a card.
 */
export const MAX_SQUARES = 6;

/** A picture in the room (core/sync/room-table.ts), or one square of a sheet of them. */
export interface FacePicture {
	/** The SHA-256 of its bytes; while a file is being opened, its link. */
	file: string;
	/** Which square it is, counted along each row from 0. */
	square?: { columns: number; rows: number; at: number };
	/** Its file has it upside down. */
	over?: true;
}

/** A side of a piece: its words, on its colour (`#rrggbb`); no colour is a card's plain back. */
export interface PieceFace {
	words?: string;
	/** What its maker wrote about it, in lines; read with the card up close. */
	about?: string;
	colour?: string;
	/** The words' own colour (`#rrggbb`), else whichever of black and white reads best. */
	ink?: string;
	/** Shown in place of the words, which are then only its name. */
	picture?: FacePicture;
}

/** One card, token or board: what is on each side of it. */
export interface PieceSides {
	front: PieceFace;
	back: PieceFace;
	/** What the file it was opened from calls it, for that table's own scripts; never shown. */
	ref?: string;
}

/** What a bag holds: a piece, or a pile of them, as it was put in. */
export interface BagItem extends LiveParts {
	shape: Exclude<PieceShape, 'bag'>;
	down?: true;
	size?: Size;
	square?: true;
	pile: PieceSides[];
	ref?: string;
}

export interface Piece extends LiveParts {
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
	/** Its own size, when not its shape's (`PIECE_SIZE`). */
	size?: Size;
	/** A token with corners. */
	square?: true;
	/** What is in the pile, from the bottom up; the last is on top. A bag's is the bag itself. */
	pile: PieceSides[];
	/** What is in a bag. */
	inside?: BagItem[];
	/** A bag that never runs out: what is taken from it is a copy. */
	endless?: true;
	/** Whose hand it is in, by member id: always one card or token, and no longer on the table. */
	holder?: string;
	/** A deck's or a bag's own (`PieceSides.ref`). */
	ref?: string;
	/** What its maker calls it, for everyone to see: a deck of "Shops". */
	name?: string;
	/** How many of it everyone is dealt the first time, when its maker says; then it is one each. */
	deal?: number;
	/** Changes with what is in the pile or the bag, so a look inside is known to be out of date. */
	rev?: number;
}

/** A piece as every device at the table sees it: the side that is up, and how many are under it. */
export interface ShownPiece extends Omit<
	Piece,
	'pile' | 'inside' | 'endless' | 'holder' | 'ref' | 'rev'
> {
	/** How many are in the pile, or in the bag. */
	count: number;
	face: PieceFace;
}

/** A piece in this person's own hand, or one they see on looking inside a pile or a bag. */
export interface OwnPiece extends LiveParts {
	id: string;
	shape: PieceShape;
	face: PieceFace;
	/** How many it is, when a bag holds a pile. */
	count?: number;
	size?: Size;
	square?: true;
}

/** What stays with a piece wherever it goes: its own size and corners, and what can be read on it. */
export const cutOf = ({
	size,
	square,
	die,
	counter,
	clock
}: Pick<Piece, 'size' | 'square' | keyof LiveParts>) => ({
	...(size ? { size } : {}),
	...(square ? { square } : {}),
	...(die ? { die } : {}),
	...(counter === undefined ? {} : { counter }),
	...(clock ? { clock } : {})
});

const topOf = (piece: Pick<Piece, 'pile'>): PieceSides => piece.pile[piece.pile.length - 1];

/** How big a piece is on the table. */
export const sizeOfPiece = ({ shape, size }: Pick<Piece, 'shape' | 'size'>): Size =>
	size ?? PIECE_SIZE[shape];

/** How many pieces are in the pile, or in the bag. */
export const countOf = (piece: Piece): number =>
	piece.shape === 'bag' ? (piece.inside?.length ?? 0) : piece.pile.length;

/** The side of the top piece that everyone can see. */
export const faceUp = (piece: Pick<Piece, 'pile' | 'down'>): PieceFace =>
	piece.down ? topOf(piece).back : topOf(piece).front;

/** Every side of everything in it, as its pictures and its words are read. */
export const facesOf = ({ pile, die }: Pick<Piece, 'pile' | 'die'>): PieceFace[] => [
	...pile.flatMap(({ front, back }) => [front, back]),
	...(die?.faces ?? [])
];

/** How many sides a piece has with all that is in it: at most `MAX_FACES`. */
export const facesIn = (piece: Pick<Piece, 'pile' | 'die' | 'inside'>): number =>
	[piece, ...(piece.inside ?? [])].reduce(
		(sum, { pile, die }) => sum + 2 * pile.length + (die?.faces?.length ?? 0),
		0
	);

/** An allow-list, so nothing under the side that is up ever reaches a device. */
export function shownPiece(piece: Piece): ShownPiece {
	const { id, shape, x, y, z, turn, down, locked, name, deal } = piece;
	return {
		id,
		shape,
		x,
		y,
		z,
		turn,
		...(down ? { down } : {}),
		...(locked ? { locked } : {}),
		...(name ? { name } : {}),
		...(deal ? { deal } : {}),
		...cutOf(piece),
		count: countOf(piece),
		face: faceUp(piece)
	};
}

/** What someone sees on looking inside: every front, a pile's top first. Each is known by its place. */
export function insideOf(piece: Piece): OwnPiece[] {
	if (piece.shape === 'bag')
		return (piece.inside ?? []).map(({ shape, pile, ...item }, at) => ({
			id: String(at),
			shape,
			...cutOf(item),
			face: topOf({ pile }).front,
			...(pile.length > 1 ? { count: pile.length } : {})
		}));
	return piece.pile
		.map((sides, at) => ({
			id: String(at),
			shape: piece.shape,
			...cutOf(piece),
			face: sides.front
		}))
		.reverse();
}

/** This person's own hand, in the order they took it. */
export const handOf = (pieces: Iterable<Piece>, member: string): OwnPiece[] =>
	[...pieces]
		.filter((piece) => piece.holder === member)
		.sort((a, b) => a.z - b.z)
		.map((piece) => ({
			id: piece.id,
			shape: piece.shape,
			...cutOf(piece),
			face: topOf(piece).front
		}));

/** Whether a piece of this shape can be in a hand, and in a pile. */
export const canHold = (shape: PieceShape): boolean => shape === 'card' || shape === 'token';
/** Whether a piece of this shape can be put in a bag. */
export const canBag = (shape: PieceShape): boolean =>
	shape !== 'bag' && shape !== 'board' && shape !== 'tray';
/** Whether it has another side, so it can be turned over. */
export const hasBack = (shape: PieceShape): boolean => canHold(shape) || shape === 'board';
/** Whether it can be turned round: a bag and a die look the same from every side. */
export const turnsRound = (shape: PieceShape): boolean => shape !== 'bag' && shape !== 'die';

/** Whether dropping `piece` on `onto` puts it in that bag, or makes one pile of them. */
export function canStack(
	piece: Pick<ShownPiece, 'id' | 'shape' | 'count'>,
	onto: Pick<ShownPiece, 'id' | 'shape' | 'count'>
): boolean {
	return (
		piece.id !== onto.id &&
		(onto.shape === 'bag'
			? canBag(piece.shape) && onto.count < MAX_PILE
			: canHold(piece.shape) && piece.shape === onto.shape && piece.count + onto.count <= MAX_PILE)
	);
}

/** What lies under the rest: a board, then a dice tray. */
const UNDER: Partial<Record<PieceShape, number>> = { board: 2, tray: 1 };
/** The order pieces are drawn in, from the bottom up. */
export const drawnOrder = (
	a: Pick<ShownPiece, 'shape' | 'z'>,
	b: Pick<ShownPiece, 'shape' | 'z'>
): number => (UNDER[b.shape] ?? 0) - (UNDER[a.shape] ?? 0) || a.z - b.z;

/** The piece a dropped one lands on: the topmost it can join whose middle is under it. */
export function pileUnder(
	piece: Pick<ShownPiece, 'id' | 'shape' | 'count'>,
	at: { x: number; y: number },
	pieces: Iterable<ShownPiece>
): ShownPiece | undefined {
	return [...pieces]
		.filter((other) => {
			const { width, height } = sizeOfPiece(other);
			return (
				canStack(piece, other) &&
				Math.abs(other.x - at.x) < width / 2 &&
				Math.abs(other.y - at.y) < height / 2
			);
		})
		.sort(drawnOrder)
		.at(-1);
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** The piece that lies under a place: the topmost at least this wide. */
export const pieceUnder = (
	at: { x: number; y: number },
	least: number,
	pieces: Iterable<ShownPiece>
): ShownPiece | undefined =>
	[...pieces]
		.filter((piece) => {
			const { width, height } = sizeOfPiece(piece);
			return (
				Math.max(width, height) >= least &&
				Math.abs(piece.x - at.x) < width / 2 &&
				Math.abs(piece.y - at.y) < height / 2
			);
		})
		.sort(drawnOrder)
		.at(-1);

/** The dice tray this place is in, the topmost of them. */
export function trayUnder<T extends Pick<Piece, 'shape' | 'size' | 'x' | 'y' | 'z' | 'turn'>>(
	at: { x: number; y: number },
	pieces: Iterable<T>
): T | undefined {
	return [...pieces]
		.filter((piece) => {
			if (piece.shape !== 'tray') return false;
			const { left, top, width, height } = insideTray(piece);
			return at.x > left && at.x < left + width && at.y > top && at.y < top + height;
		})
		.sort(drawnOrder)
		.at(-1);
}

/** The room between a dice tray's sides, as it is turned. */
export function insideTray(
	tray: Pick<Piece, 'shape' | 'size' | 'x' | 'y' | 'turn'>
): Size & { left: number; top: number } {
	const size = sizeOfPiece(tray);
	const [across, down] = tray.turn % 2 ? [size.height, size.width] : [size.width, size.height];
	return {
		left: tray.x - across / 2 + TRAY_RIM,
		top: tray.y - down / 2 + TRAY_RIM,
		width: across - 2 * TRAY_RIM,
		height: down - 2 * TRAY_RIM
	};
}

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/** A place on the table, to a tenth of a unit, so a move is a short message. */
export function onTable(x: number, y: number, table = TABLE_SIZE): { x: number; y: number } {
	const round = (value: number) => Math.round(value * 10) / 10;
	return { x: round(clamp(x, table.width)), y: round(clamp(y, table.height)) };
}
