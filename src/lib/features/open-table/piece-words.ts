/** The open table's pieces, hidden areas and log, in words. */
import type { TableLine } from '#lib/core/open-table/acts.ts';
import { upWords } from '#lib/core/open-table/live-parts.ts';
import { seesInto, type HiddenArea } from '#lib/core/open-table/hidden-areas.ts';
import type { OwnPiece, PieceShape, ShownPiece } from '#lib/core/open-table/pieces.ts';
import type { Seating } from '#lib/core/open-table/places.ts';
import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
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

/** Who of these people sees into a hidden area. */
export const seersIn = (
	area: HiddenArea,
	people: readonly LobbyPerson[],
	seating: Seating | undefined
): LobbyPerson[] => people.filter(({ id }) => seesInto(area, id, seating));

/** What a hidden area is called to this person: who of everyone here sees into it. */
export function areaName(seers: readonly LobbyPerson[], member: string, everyone: number): string {
	if (!seers.length) return t('open-table.seenBy.nobody');
	if (seers.length === everyone && everyone > 1) return t('open-table.seenBy.everyone');
	const others = seers.filter(({ id }) => id !== member).map(({ name }) => name);
	if (others.length === seers.length) return intl.list(others);
	return others.length
		? intl.list([t('open-table.seenBy.you'), ...others])
		: t('open-table.seenBy.onlyYou');
}

/** What someone did, after their name. */
export const didWords = ({ did, shape, count, words, reads = '' }: TableLine): string =>
	t(`open-table.did.${did}`, { what: named(shape, count ?? 1, words), reads });
