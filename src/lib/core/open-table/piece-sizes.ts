/** The sizes a maker picks from, for a table and for the pieces on it (plan M254). */
import { LEAST_SIZE } from './table-pictures.ts';
import type { FilePiece } from './loaded.ts';
import { PIECE_SIZE, TABLE_SIZE, type PieceShape, type Size } from './pieces.ts';

/** A piece's shape takes some of these: only cards are square, and only a board is the table's. */
export const SIZE_IDS = ['small', 'medium', 'large', 'square', 'table'] as const;
export type SizeId = (typeof SIZE_IDS)[number];

const scaled = ({ width, height }: Size, by: number): Size => ({
	width: Math.round(width * by * 10) / 10,
	height: Math.round(height * by * 10) / 10
});

/** As long as `size` and with a picture's own shape, unless that is all but the same. */
function shapedAs({ width, height }: Size, ratio: number | undefined): Size {
	if (!ratio || Math.abs((ratio * height) / width - 1) < 0.03) return { width, height };
	const side = Math.max(width, height);
	const size =
		ratio > 1 ? { width: side, height: side / ratio } : { width: side * ratio, height: side };
	return { width: Math.max(LEAST_SIZE, size.width), height: Math.max(LEAST_SIZE, size.height) };
}

/**
 * The sizes for a piece of this shape on a table this big, `medium` being its usual one. `ratio`
 * is its picture's width over its height, which it takes the shape of.
 */
export function sizesFor(
	shape: PieceShape,
	table: Size,
	ratio?: number
): Partial<Record<SizeId, Size>> {
	const usual = shapedAs(PIECE_SIZE[shape], ratio);
	return {
		small: scaled(usual, 0.7),
		medium: scaled(usual, 1),
		large: scaled(usual, 1.5),
		...(shape === 'card' ? { square: { width: 12, height: 12 } } : {}),
		...(shape === 'board' ? { table } : {})
	};
}

const same = (a: Size, b: Size) => a.width === b.width && a.height === b.height;

/** Which of them it is; none for a size of its own, as an opened file's piece has. */
export function sizeIdOf(
	{ shape, size }: Pick<FilePiece, 'shape' | 'size'>,
	table: Size,
	ratio?: number
): SizeId | undefined {
	const { width, height } = size ?? PIECE_SIZE[shape];
	if (height === undefined) return undefined;
	const sizes = sizesFor(shape, table, ratio);
	return SIZE_IDS.find((id) => sizes[id] && same(sizes[id], { width, height }));
}

/** The size to keep for one of them: none for a piece's usual one. */
export function sizeFor(
	shape: PieceShape,
	table: Size,
	id: SizeId,
	ratio?: number
): Size | undefined {
	const size = sizesFor(shape, table, ratio)[id];
	return size && same(size, PIECE_SIZE[shape]) ? undefined : size;
}

/** What takes its picture's shape: nothing is played on a bag, and a die draws its own sides. */
const TAKES_SHAPE: readonly PieceShape[] = ['card', 'token', 'board'];

/** The piece as small or large as it was, in the shape of the picture it now has. */
export function reshaped<T extends Pick<FilePiece, 'shape' | 'size'>>(
	piece: T,
	table: Size,
	before: number | undefined,
	after: number | undefined
): T {
	const id = sizeIdOf(piece, table, before);
	if (!TAKES_SHAPE.includes(piece.shape) || !id || id === 'square' || id === 'table') return piece;
	const { size: _size, ...rest } = piece;
	void _size;
	const size = sizeFor(piece.shape, table, id, after);
	return { ...rest, ...(size ? { size } : {}) } as T;
}

export const TABLE_SIZES = {
	medium: TABLE_SIZE,
	large: scaled(TABLE_SIZE, 1.5),
	huge: scaled(TABLE_SIZE, 2.5)
} as const satisfies Record<string, Size>;
export type TableSizeId = keyof typeof TABLE_SIZES;

export const tableSizeIdOf = (size: Size): TableSizeId | undefined =>
	(Object.keys(TABLE_SIZES) as TableSizeId[]).find((id) => same(TABLE_SIZES[id], size));
