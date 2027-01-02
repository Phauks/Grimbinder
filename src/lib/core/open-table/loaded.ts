/**
 * A table's pieces read from JSON: every field is checked and only what a piece may have is kept.
 * The room reads what the device that runs it sends this way, since everyone there is then sent
 * it, and so is a table kept in a file, whose pictures are still links (table-file.ts).
 */
import { keptHash } from './kept-pictures.ts';
import { stoppedIn } from '../words/stopped-words.ts';
import { readBooks, type TableBook } from './books.ts';
import { readLiveParts } from './live-parts.ts';
import {
	canHold,
	facesOf,
	hasBack,
	MAX_ABOUT,
	MAX_NAME_WORDS,
	MAX_PIECE_LENGTH,
	MAX_PIECES,
	MAX_DEAL,
	MAX_PILE,
	MAX_SIDES,
	MAX_SQUARES,
	MAX_TABLE_SIZE,
	onTable,
	PIECE_SHAPES,
	shuffled,
	TABLE_SIZE,
	type BagItem,
	type Piece,
	type PieceFace,
	type PieceSides,
	type Size
} from './pieces.ts';
import { readSeating, type Seating } from './places.ts';

export interface LoadedTable {
	name: string;
	size: Size;
	pieces: Piece[];
	/** The files of its screens' pictures in the room (screens.ts), which are on no piece. */
	pictures: string[];
	books: TableBook[];
	seating?: Seating;
}

export const MAX_TABLE_NAME = 60;
const MAX_LINK = 2000;
const MAX_SCREEN_PICTURES = 600;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown, most: number): unknown[] =>
	Array.isArray(value) ? value.slice(0, most) : [];
/** The SHA-256 a picture is called by in the room. */
const isFile = (value: unknown): value is string =>
	typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const colour = (value: unknown) =>
	typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value) ? value : undefined;
const between = (value: unknown, low: number, high: number): number | undefined =>
	typeof value === 'number' && value >= low && value <= high ? value : undefined;
const wholeBetween = (value: unknown, low: number, high: number): number | undefined =>
	Number.isInteger(value) ? between(value, low, high) : undefined;

/**
 * A piece's size in a file, which may leave its shape to its picture: without a height it is as
 * tall as the picture makes it, and with `widens`, how wide a square picture is, as wide as the
 * picture makes it. Without a picture it is `width`.
 */
export type FileSize = { width: number; height?: number; widens?: number };
type Sized<T extends { size?: Size }> = Omit<T, 'size'> & { size?: FileSize };
export type FileBagItem = Sized<BagItem>;
export type FilePiece = Omit<Sized<Piece>, 'id' | 'z' | 'inside' | 'holder' | 'rev'> & {
	inside?: FileBagItem[];
	/** The room shuffles it as it is put out, so nobody knows its order, not even its maker. */
	shuffled?: true;
};

/** What a file's pieces may have that the room's may not. */
interface PictureRules {
	/** Whether this names a picture. */
	named: (file: string) => boolean;
	/** The most squares a sheet has. */
	squares: number;
	/** Whether a size may leave its shape to the picture. */
	openSize: boolean;
}

/** In the room a picture is known by the SHA-256 of its bytes, and has been checked. */
const IN_ROOM: PictureRules = {
	named: (file) => /^[0-9a-f]{64}$/.test(file),
	squares: MAX_SQUARES,
	openSize: false
};
/** In a file it is a link or one of its maker's own (kept-pictures.ts), and a sheet may be one that is cut up on its way to the room. */
const IN_FILE: PictureRules = {
	named: (file) =>
		keptHash(file) !== undefined ||
		(file.length <= MAX_LINK && URL.canParse(file) && new URL(file).protocol === 'https:'),
	squares: 100,
	openSize: true
};

/** Its words, unless they are some the app takes from nobody. */
export function readWords(raw: unknown, most: number): string {
	const words = typeof raw === 'string' ? raw.slice(0, most).trim() : '';
	return words && !stoppedIn(words) ? words : '';
}

function readFace(raw: unknown, rules: PictureRules): PieceFace {
	if (!isObject(raw)) return {};
	const words = readWords(raw.words, MAX_NAME_WORDS);
	const about = readWords(raw.about, MAX_ABOUT);
	const [ground, ink] = [colour(raw.colour), colour(raw.ink)];
	const picture = isObject(raw.picture) ? raw.picture : {};
	const sheet = isObject(picture.square) ? picture.square : {};
	const columns = wholeBetween(sheet.columns, 1, rules.squares);
	const rows = wholeBetween(sheet.rows, 1, rules.squares);
	// One square of a sheet too large to have been checked is never shown.
	const checked =
		!isObject(picture.square) || (!!columns && !!rows && columns * rows <= rules.squares);
	const file = checked && typeof picture.file === 'string' && rules.named(picture.file);
	const at = columns && rows ? wholeBetween(sheet.at, 0, columns * rows - 1) : undefined;
	return {
		...(words ? { words } : {}),
		...(about ? { about } : {}),
		...(ground ? { colour: ground } : {}),
		...(ink ? { ink } : {}),
		...(file
			? {
					picture: {
						file: picture.file as string,
						...(picture.over === true ? { over: true as const } : {}),
						...(at === undefined ? {} : { square: { columns: columns!, rows: rows!, at } })
					}
				}
			: {})
	};
}

/** The size of a table. */
export function readSize(raw: unknown): Size | undefined {
	if (!isObject(raw)) return undefined;
	const width = between(raw.width, 1, MAX_TABLE_SIZE.width);
	const height = between(raw.height, 1, MAX_TABLE_SIZE.height);
	return width && height ? { width, height } : undefined;
}

function readPieceSize(raw: unknown, { openSize }: PictureRules): FileSize | undefined {
	if (!openSize || !isObject(raw)) return readSize(raw);
	const width = between(raw.width, 1, MAX_TABLE_SIZE.width);
	if (width === undefined) return undefined;
	if (raw.height === undefined) return { width };
	const size = readSize(raw);
	const widens = between(raw.widens, 1, MAX_TABLE_SIZE.width);
	return size && { ...size, ...(widens ? { widens } : {}) };
}

const readRef = (raw: unknown): { ref?: string } =>
	typeof raw === 'string' && /^[\w-]{1,20}$/.test(raw) ? { ref: raw } : {};

const readPile = (raw: unknown, rules: PictureRules): PieceSides[] =>
	list(raw, MAX_PILE)
		.filter(isObject)
		.map(({ front, back, ref }) => ({
			front: readFace(front, rules),
			back: readFace(back, rules),
			...readRef(ref)
		}));

/** What a piece and one in a bag have in common; none when there is nothing in it. */
function readItem(raw: Json, rules: PictureRules) {
	const shape = PIECE_SHAPES.find((s) => s === raw.shape);
	const pile = readPile(raw.pile, rules);
	const parts = shape && readLiveParts(shape, raw, (face) => readFace(face, rules));
	if (!shape || !pile.length || !parts) return undefined;
	const size = readPieceSize(raw.size, rules);
	return {
		shape,
		...(raw.down === true && hasBack(shape) ? { down: true as const } : {}),
		...(size ? { size } : {}),
		...(raw.square === true ? { square: true as const } : {}),
		...readRef(raw.ref),
		...parts,
		// Only cards and tokens are ever in a pile.
		pile: canHold(shape) ? pile : pile.slice(0, 1)
	};
}

function readPlaced(raw: unknown, size: Size, rules: PictureRules): FilePiece | undefined {
	const item = isObject(raw) ? readItem(raw, rules) : undefined;
	if (!item || !isObject(raw)) return undefined;
	const [x, y] = [between(raw.x, 0, size.width), between(raw.y, 0, size.height)];
	if (x === undefined || y === undefined) return undefined;
	const inside = list(raw.inside, MAX_PILE).flatMap((one): FileBagItem[] => {
		const read = isObject(one) ? readItem(one, rules) : undefined;
		return read && read.shape !== 'bag' ? [{ ...read, shape: read.shape }] : [];
	});
	const name = readWords(raw.name, MAX_NAME_WORDS);
	const deal =
		canHold(item.shape) || item.shape === 'bag' ? wholeBetween(raw.deal, 1, MAX_DEAL) : undefined;
	const piece: FilePiece = {
		...item,
		...(name ? { name } : {}),
		...onTable(x, y, size),
		turn: wholeBetween(raw.turn, 0, 3) ?? 0,
		...(raw.locked === true ? { locked: true } : {}),
		...(deal ? { deal } : {}),
		...(raw.shuffled === true && canHold(item.shape) ? { shuffled: true } : {}),
		...(item.shape === 'bag' ? { inside, ...(raw.endless === true ? { endless: true } : {}) } : {})
	};
	return JSON.stringify(piece).length > MAX_PIECE_LENGTH ? undefined : piece;
}

/** A piece on a table of this size, with this id; none when it isn't one. */
export function readPiece(raw: unknown, size: Size, id: string): Piece | undefined {
	const read = readPlaced(raw, size, IN_ROOM);
	if (!read) return undefined;
	const { shuffled: _mixed, ...piece } = read;
	void _mixed;
	// The room's rules read no size without its height.
	return { ...(piece as Omit<Piece, 'id' | 'z'>), id, z: 0 };
}

/** The pieces of a table in a file, from the bottom up; none when there are more than it may have. */
export function readFilePieces(raw: unknown, size: Size): FilePiece[] | undefined {
	const pieces = list(raw, MAX_PIECES).flatMap((one) => readPlaced(one, size, IN_FILE) ?? []);
	return sidesIn(pieces) > MAX_SIDES ? undefined : pieces;
}

/** How many cards are in every deck and bag together. */
const sidesIn = (pieces: readonly Pick<FilePiece, 'pile' | 'inside'>[]): number =>
	pieces
		.flatMap((p) => [p.pile, ...(p.inside ?? []).map((one) => one.pile)])
		.reduce((sum, pile) => sum + pile.length, 0);

/** No table is smaller than the one the app puts out. */
export const isTableSize = ({ width, height }: Size): boolean =>
	width >= TABLE_SIZE.width && height >= TABLE_SIZE.height;

/**
 * The table in this JSON as it is put out, each piece with an id from `id` and the decks that
 * start shuffled in an order from `random`; none when it isn't one.
 */
export function readLoadedTable(
	json: unknown,
	id: () => string,
	random: () => number
): LoadedTable | undefined {
	if (!isObject(json) || !Array.isArray(json.pieces)) return undefined;
	const size = readSize(json.size);
	if (!size || !isTableSize(size)) return undefined;
	const pieces = json.pieces.slice(0, MAX_PIECES).flatMap((raw, at): Piece[] => {
		// An id of our own, never the file's, which whoever has the file could look a hidden card up by.
		const piece = readPiece(raw, size, id());
		if (!piece) return [];
		const mixed = (raw as Json).shuffled === true && canHold(piece.shape);
		return [{ ...piece, z: at + 1, ...(mixed ? { pile: shuffled(piece.pile, random) } : {}) }];
	});
	if (sidesIn(pieces) > MAX_SIDES) return undefined;
	const pictures = list(json.pictures, MAX_SCREEN_PICTURES).filter(isFile);
	const books = readBooks(json.books, id);
	const seating = readSeating(json.seating, size);
	return {
		...{ name: readWords(json.name, MAX_TABLE_NAME), size, pieces, pictures, books },
		...(seating ? { seating } : {})
	};
}

/** The pictures its pieces show, by the names their files have in the room. */
export const picturesOf = (pieces: readonly Piece[]): Set<string> =>
	new Set(
		pieces
			.flatMap((piece) => [piece, ...(piece.inside ?? [])].flatMap(facesOf))
			.flatMap(({ picture }) => picture?.file ?? [])
	);
