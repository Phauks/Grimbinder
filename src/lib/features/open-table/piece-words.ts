/** The open table's pieces and log, in words. */
import type { TableLine } from '#lib/core/open-table/acts.ts';
import { upWords } from '#lib/core/open-table/live-parts.ts';
import type { OwnPiece, ShownPiece } from '#lib/core/open-table/pieces.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

/** What a piece is, as everyone can see it: its words, else how many of what. */
function named({ shape, as, count = 1, words }: TableLine): string {
	if (!shape) return '';
	if (as) return t(`open-table.the.${as}`);
	if (words) return words;
	return count > 1 ? t(`open-table.many.${shape}`, { count }) : t(`open-table.a.${shape}`);
}

/** What a pile is for, by name; none for any other piece. */
export const pileName = (piece: ShownPiece | OwnPiece): string | undefined =>
	'use' in piece && piece.use ? t(`open-table.pile.${piece.use.as}`) : undefined;

/** A piece's name on its own, with the side that is up on a die and the number on a counter. */
export function pieceName(piece: ShownPiece | OwnPiece): string {
	const { shape, count = 1, face, die, counter } = piece;
	const pile = pileName(piece);
	if (pile) return face.words ? t('open-table.reads', { name: pile, reads: face.words }) : pile;
	const name = face.words || t(`open-table.shape.${shape}`);
	if (die) return t('open-table.reads', { name, reads: upWords(die) });
	if (counter !== undefined) return t('open-table.reads', { name, reads: intl.number(counter) });
	if (face.words) return name;
	return count > 1 && shape !== 'bag' ? t(`open-table.many.${shape}`, { count }) : name;
}

/** What someone did, after their name. */
export function didWords(line: TableLine): string {
	const did = t(`open-table.did.${line.did}`, { what: named(line), reads: line.reads ?? '' });
	return line.refilled ? t('open-table.did.refilled', { did }) : did;
}
