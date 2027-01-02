/**
 * A table opened from a file, as the device that runs the room sends it: every field is checked
 * and only what a piece may have is kept, since everyone in the room is then sent it.
 */
import { stoppedIn } from '../words/stopped-words.ts';
import { readLiveParts } from './live-parts.ts';
import { NO_PICTURE_COLOUR } from './piece-colours.ts';
import {
	canHold,
	facesOf,
	hasBack,
	MAX_ABOUT,
	MAX_NAME_WORDS,
	MAX_PIECES,
	MAX_PILE,
	MAX_SQUARES,
	MAX_TABLE_SIZE,
	onTable,
	PIECE_SHAPES,
	TABLE_SIZE,
	type BagItem,
	type Piece,
	type PieceFace,
	type PieceSides,
	type Size
} from './pieces.ts';

export interface LoadedTable {
	name: string;
	size: Size;
	pieces: Piece[];
	/** The files of its screens' pictures in the room (screens.ts), which are on no piece. */
	pictures: string[];
}

/** Every card in every deck and bag of it; the largest mod tried has about 4,000. */
const MAX_SIDES = 10_000;
const MAX_NAME = 60;
const MAX_SCREEN_PICTURES = 600;
/** Of one piece with all that is in it: stored whole, beside a copy of it in the log to undo. */
const MAX_PIECE_LENGTH = 800_000;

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

/** Its words, unless they are some the app takes from nobody. */
function readWords(raw: unknown, most: number): string {
	const words = typeof raw === 'string' ? raw.slice(0, most).trim() : '';
	return words && !stoppedIn(words) ? words : '';
}

function readFace(raw: unknown): PieceFace {
	if (!isObject(raw)) return {};
	const words = readWords(raw.words, MAX_NAME_WORDS);
	const about = readWords(raw.about, MAX_ABOUT);
	const [ground, ink] = [colour(raw.colour), colour(raw.ink)];
	const picture = isObject(raw.picture) ? raw.picture : {};
	const sheet = isObject(picture.square) ? picture.square : {};
	const columns = wholeBetween(sheet.columns, 1, MAX_SQUARES);
	const rows = wholeBetween(sheet.rows, 1, MAX_SQUARES);
	// One square of a sheet too large to have been checked is never shown.
	const checked =
		!isObject(picture.square) || (!!columns && !!rows && columns * rows <= MAX_SQUARES);
	const file = checked && isFile(picture.file);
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

function readSize(raw: unknown): Size | undefined {
	if (!isObject(raw)) return undefined;
	const width = between(raw.width, 1, MAX_TABLE_SIZE.width);
	const height = between(raw.height, 1, MAX_TABLE_SIZE.height);
	return width && height ? { width, height } : undefined;
}

const readGuid = (raw: unknown): { guid?: string } =>
	typeof raw === 'string' && /^[\w-]{1,20}$/.test(raw) ? { guid: raw } : {};

const readPile = (raw: unknown): PieceSides[] =>
	list(raw, MAX_PILE)
		.filter(isObject)
		.map(({ front, back, guid }) => ({
			front: readFace(front),
			back: readFace(back),
			...readGuid(guid)
		}));

/** What a piece and one in a bag have in common; none when there is nothing in it. */
function readItem(raw: Json) {
	const shape = PIECE_SHAPES.find((s) => s === raw.shape);
	const pile = readPile(raw.pile);
	const parts = shape && readLiveParts(shape, raw, readFace);
	if (!shape || !pile.length || !parts) return undefined;
	const size = readSize(raw.size);
	return {
		shape,
		...(raw.down === true && hasBack(shape) ? { down: true as const } : {}),
		...(size ? { size } : {}),
		...(raw.square === true ? { square: true as const } : {}),
		...readGuid(raw.guid),
		...parts,
		// Only cards and tokens are ever in a pile.
		pile: canHold(shape) ? pile : pile.slice(0, 1)
	};
}

/** A piece on a table of this size, with this id; none when it isn't one. */
export function readPiece(raw: unknown, size: Size, id: string): Piece | undefined {
	const item = isObject(raw) ? readItem(raw) : undefined;
	if (!item || !isObject(raw)) return undefined;
	const [x, y] = [between(raw.x, 0, size.width), between(raw.y, 0, size.height)];
	if (x === undefined || y === undefined) return undefined;
	const inside = list(raw.inside, MAX_PILE).flatMap((one): BagItem[] => {
		const read = isObject(one) ? readItem(one) : undefined;
		return read && read.shape !== 'bag' ? [{ ...read, shape: read.shape }] : [];
	});
	const piece: Piece = {
		...item,
		id,
		...onTable(x, y, size),
		z: 0,
		turn: wholeBetween(raw.turn, 0, 3) ?? 0,
		...(raw.locked === true ? { locked: true } : {}),
		...(item.shape === 'bag' ? { inside, ...(raw.endless === true ? { endless: true } : {}) } : {})
	};
	return JSON.stringify(piece).length > MAX_PIECE_LENGTH ? undefined : piece;
}

/** The table in this JSON, each piece with an id from `id`; none when it isn't one. */
export function readLoadedTable(json: unknown, id: () => string): LoadedTable | undefined {
	if (!isObject(json) || !Array.isArray(json.pieces)) return undefined;
	const size = readSize(json.size);
	if (!size || size.width < TABLE_SIZE.width || size.height < TABLE_SIZE.height) return undefined;
	const pieces = json.pieces.slice(0, MAX_PIECES).flatMap((raw, at): Piece[] => {
		// An id of our own, never the file's, which whoever has the file could look a hidden card up by.
		const piece = readPiece(raw, size, id());
		return piece ? [{ ...piece, z: at + 1 }] : [];
	});
	const sides = pieces.flatMap((p) => [p.pile, ...(p.inside ?? []).map((one) => one.pile)]);
	if (sides.reduce((sum, pile) => sum + pile.length, 0) > MAX_SIDES) return undefined;
	const pictures = list(json.pictures, MAX_SCREEN_PICTURES).filter(isFile);
	return { name: readWords(json.name, MAX_NAME), size, pieces, pictures };
}

/** The pictures its pieces show, by the names their files have in the room. */
export const picturesOf = (pieces: readonly Piece[]): Set<string> =>
	new Set(
		pieces
			.flatMap((piece) => [piece, ...(piece.inside ?? [])].flatMap(facesOf))
			.flatMap(({ picture }) => picture?.file ?? [])
	);

/**
 * A piece, or a card in the list of them, without this picture: a side that showed it is a plain
 * one with its words. None when it isn't on it.
 */
export function withoutPicture<T extends object>(from: T, file: string): T | undefined {
	let found = false;
	const without = (value: unknown, onDie: boolean): unknown => {
		if (Array.isArray(value)) return value.map((one) => without(one, onDie));
		if (!isObject(value)) return value;
		const { picture, ...rest } = value;
		if (isObject(picture) && picture.file === file) {
			found = true;
			// A die's own colour shows on a side with none.
			return onDie ? rest : { colour: NO_PICTURE_COLOUR, ...rest };
		}
		return Object.fromEntries(
			Object.entries(value).map(([key, one]) => [key, without(one, onDie || key === 'die')])
		);
	};
	const made = without(from, false) as T;
	return found ? made : undefined;
}
