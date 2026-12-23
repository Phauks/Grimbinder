/**
 * The Game designer's sections for a secret word game (Trevor, 2026-12-23: "The cards players
 * are dealt"), in place of the board's parts, and which of them each of the file's problems is
 * shown in.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import type { Designer } from '../designer.svelte.ts';
import type { DesignerSection } from '../designer-pieces.ts';
import { isWithin, sectionsBy } from '../table/table-fields.ts';

/** `game.cards` is no part of the file: what each role's card holds is written with the roles. */
type SectionId =
	'game.alignments' | 'game.types' | 'game.cards' | 'game.word' | 'game.clues' | 'game.vote';

/** The settings shown under Cards and under Vote and points, wherever the file keeps them. */
const CARD_PATH =
	/^game\.(setup(?![a-z])|types$|types\[\d+\]\.(card|rest|count|guess|notFirst)(?![a-z]))/i;
const WIN_LINE = /^game\.alignments\[\d+\]\.winLine$/;

/** The section a problem at `path` belongs to; none for the file's own details. */
export function sectionOf(path: string): SectionId | undefined {
	if (CARD_PATH.test(path)) return 'game.cards';
	if (WIN_LINE.test(path)) return 'game.vote';
	return (['game.alignments', 'game.types', 'game.word', 'game.clues', 'game.vote'] as const).find(
		(at) => isWithin(path, at)
	);
}

export function wordSections(designer: Designer): DesignerSection[] {
	const section = sectionsBy(designer, sectionOf);
	const draws = designer.wordParts.clues.by === 'draw';
	return [
		section('game.alignments', t('table-designer.teams'), 'alignment'),
		section('game.types', t('table-designer.roles'), 'tag'),
		section('game.cards', t('word-designer.cards'), 'deal'),
		section('game.word', t('word-designer.word'), 'glossary'),
		section('game.clues', t('word-designer.clues'), draws ? 'pen' : 'players'),
		section('game.vote', t('word-designer.vote'), 'nominator')
	];
}
