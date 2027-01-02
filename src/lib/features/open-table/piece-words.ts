/** The open table's pieces and log, in words. */
import type { TableLine } from '#lib/core/open-table/acts.ts';
import { upWords } from '#lib/core/open-table/live-parts.ts';
import type { OwnPiece, PieceShape, ShownPiece } from '#lib/core/open-table/pieces.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

/** What a piece is, as everyone can see it: its words, else how many of what. */
function named(shape: PieceShape | undefined, count: number, words: string | undefined): string {
	if (!shape) return '';
	if (words) return words;
	return count > 1 ? t(`open-table.many.${shape}`, { count }) : t(`open-table.a.${shape}`);
}

/** A piece's name on its own, with the side that is up on a die and the number on a counter. */
export function pieceName({ shape, count = 1, face, die, counter }: ShownPiece | OwnPiece): string {
	const name = face.words || t(`open-table.shape.${shape}`);
	if (die) return t('open-table.reads', { name, reads: upWords(die) });
	if (counter !== undefined) return t('open-table.reads', { name, reads: intl.number(counter) });
	if (face.words) return name;
	return count > 1 && shape !== 'bag' ? t(`open-table.many.${shape}`, { count }) : name;
}

/** What someone did, after their name. */
export const didWords = ({ did, shape, count, words, reads = '', from, to }: TableLine): string =>
	t(`open-table.did.${did}`, {
		what: named(shape, count ?? 1, words),
		reads,
		from: from ?? t('open-table.someone'),
		to: to ?? t('open-table.someone')
	});
