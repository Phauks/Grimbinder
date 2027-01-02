/** How a piece of the open table is drawn: its picture, its shape and its corners. */
import { createContext } from 'svelte';
import { sizeOfPiece, type FacePicture, type Piece } from '#lib/core/open-table/pieces.ts';

/** The room the table stands in, which its pictures load from; none until it has a code. */
export const [tableRoomOf, setTableRoom] = createContext<() => string | undefined>();
/** Where a picture loads from, by what its table calls it: its name in the room, or its link. */
export const [tablePicturesOf, setTablePictures] = createContext<(file: string) => string>();

/** The picture as a background, over the whole of what it is on: one square of a sheet, or all. */
export function pictureStyle({ square, over }: FacePicture, path: string): string {
	const { columns, rows, at } = square ?? { columns: 1, rows: 1, at: 0 };
	const share = (index: number, of: number) => (of > 1 ? (index / (of - 1)) * 100 : 0);
	return [
		`background-image: url("${path}")`,
		`background-size: ${columns * 100}% ${rows * 100}%`,
		`background-position: ${share(at % columns, columns)}% ${share(Math.floor(at / columns), rows)}%`,
		...(over ? ['rotate: 180deg'] : [])
	].join('; ');
}

/** How wide a piece is for its height. */
export function ratioOf(piece: Pick<Piece, 'shape' | 'size'>): number {
	const { width, height } = sizeOfPiece(piece);
	return width / height;
}

/** A token is round unless it was cut with corners. */
export const cornersOf = ({ shape, square }: Pick<Piece, 'shape' | 'square'>): string =>
	square ? 'square' : shape;
