/** The open table's pieces and log, in words. */
import type { TableLine } from '#lib/core/open-table/acts.ts';
import type { OwnPiece, PieceShape, ShownPiece } from '#lib/core/open-table/pieces.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What a piece is, as everyone can see it: its words, else how many of what. */
function named(shape: PieceShape | undefined, count: number, words: string | undefined): string {
	if (!shape) return '';
	if (words) return words;
	return count > 1 ? t(`open-table.many.${shape}`, { count }) : t(`open-table.a.${shape}`);
}

/** A piece's name, on its own. */
export function pieceName({ shape, count = 1, face }: ShownPiece | OwnPiece): string {
	if (face.words) return face.words;
	return count > 1 && shape !== 'bag'
		? t(`open-table.many.${shape}`, { count })
		: t(`open-table.shape.${shape}`);
}

/** What someone did, after their name. */
export const didWords = ({ did, shape, count, words }: TableLine): string =>
	t(`open-table.did.${did}`, { what: named(shape, count ?? 1, words) });
