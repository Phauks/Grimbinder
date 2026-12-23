/**
 * The Game designer's sections for a one night game (Trevor, 2026-12-22: "The night as a row of
 * role cards"), in place of the board's parts, and which of them each of the file's problems is
 * shown in.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import type { Designer } from '../designer.svelte.ts';
import type { DesignerSection } from '../designer-pieces.ts';
import { isWithin, sectionsBy } from '../table/table-fields.ts';

/** `game.wins` is no part of the file: how a team wins is written with the teams and roles. */
type SectionId = 'game.alignments' | 'game.types' | 'game.setup' | 'game.night' | 'game.wins';

/** The settings shown under Ways to win, wherever the file keeps them. */
const WIN_PATH = /^game\.(vote|alignments\[\d+\]\.(wins|winLine)|types\[\d+\]\.alsoWins)(?![a-z])/i;

/** The section a problem at `path` belongs to; none for the file's own details. */
export function sectionOf(path: string): SectionId | undefined {
	if (WIN_PATH.test(path)) return 'game.wins';
	return (['game.alignments', 'game.types', 'game.setup', 'game.night'] as const).find((at) =>
		isWithin(path, at)
	);
}

export function nightSections(designer: Designer): DesignerSection[] {
	const section = sectionsBy(designer, sectionOf);
	return [
		section('game.alignments', t('table-designer.teams'), 'alignment'),
		section('game.types', t('table-designer.roles'), 'tag'),
		section('game.setup', t('table-designer.dealing'), 'deal'),
		section('game.night', t('night-designer.night'), 'night'),
		section('game.wins', t('table-designer.wins'), 'achievement')
	];
}
