/** What the pieces of a table being made are called, and the icon of each kind. */
import { canHold, type PieceShape } from '#lib/core/open-table/pieces.ts';
import { heldCount, type DraftPiece } from '#lib/core/open-table/table-draft.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

export const SHAPE_ICON: Readonly<Record<PieceShape, IconSlot>> = {
	card: 'copy',
	token: 'layerPiece',
	board: 'layerPicture',
	bag: 'bag',
	die: 'roll',
	counter: 'asksNumber',
	clock: 'timer',
	tray: 'tray'
};

/** A deck's own name; the rest are called what is written on them. */
export const nameOf = ({ shape, name, pile }: DraftPiece): string =>
	(canHold(shape)
		? (name ?? (pile.length === 1 ? pile[0].front.words : ''))
		: pile[0].front.words) ||
	t(
		pile.length > 1
			? `table-maker.pile.${shape === 'token' ? 'token' : 'card'}`
			: `open-table.shape.${shape}`
	);

/** How many are in it, for what holds others. */
export const heldOf = (piece: DraftPiece): number | undefined =>
	canHold(piece.shape) || piece.shape === 'bag' ? heldCount(piece) : undefined;
