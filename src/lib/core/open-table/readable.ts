/** What may be read up close (CardReader.svelte), of the pieces this device was sent. */
import type { OwnPiece, ShownPiece } from './pieces.ts';

export interface ReadGroup {
	name: string;
	cards: readonly (OwnPiece | ShownPiece)[];
}

/**
 * A card, token or board with its front up; one face down says nothing, even to who is asked, and
 * the place of an empty pile has nothing on it.
 */
export function canRead(piece: OwnPiece | ShownPiece): boolean {
	const { shape, face } = piece;
	if (('down' in piece && piece.down) || piece.count === 0) return false;
	if (shape === 'card') return true;
	return (shape === 'token' || shape === 'board') && !!(face.picture || face.about);
}

/** How far apart two pieces may lie, down the table, and still be read as one row. */
const ROW = 6;

/** Those on the table that can be read, along its rows from the top. */
export function readableOn(pieces: Iterable<ShownPiece>): ShownPiece[] {
	const left = [...pieces].filter(canRead).sort((a, b) => a.y - b.y);
	const inOrder: ShownPiece[] = [];
	while (left.length) {
		const end = left.findIndex(({ y }) => y > left[0].y + ROW);
		const row = left.splice(0, end < 0 ? left.length : end);
		inOrder.push(...row.sort((a, b) => a.x - b.x));
	}
	return inOrder;
}
