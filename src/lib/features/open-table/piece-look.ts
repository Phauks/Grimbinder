/** How a piece of the open table is drawn: its shape and its corners. */
import { sizeOfPiece, type Piece } from '#lib/core/open-table/pieces.ts';

/** How wide a piece is for its height. */
export function ratioOf(piece: Pick<Piece, 'shape'>): number {
	const { width, height } = sizeOfPiece(piece);
	return width / height;
}

/** A token is round, and the rest have corners. */
export const cornersOf = ({ shape }: Pick<Piece, 'shape'>): string => shape;
