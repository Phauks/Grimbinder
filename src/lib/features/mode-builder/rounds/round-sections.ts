/**
 * The Game designer's sections for a game played a round at a time (Trevor, 2026-12-23: "The
 * round, screen by screen"), in place of the board's parts, and which of them each of the file's
 * problems is shown in.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import type { Designer } from '../designer.svelte.ts';
import type { DesignerSection } from '../designer-pieces.ts';
import { roundOf } from './round-screens.ts';
import { isWithin, sectionsBy } from '../table/table-fields.ts';
import type { RoundKind } from './round-games.ts';

/** The round's own section: no part of the file, as its screens show parts of several. */
export const ROUND = 'game.round';
type SectionId = 'game.alignments' | 'game.types' | 'game.places' | typeof ROUND;

/** What a role's card shows, and whose cards name each other, are on the round's first screen. */
const ON_CARDS =
	/^game\.(types$|types\[\d+\]\.(card|rest|neverAnswers)$|alignments\[\d+\]\.informed$)/;

/** The section a problem at `path` belongs to; none for the file's own details. */
export function sectionOf(path: string, kind?: RoundKind): SectionId | undefined {
	// A game of two rooms shows its cards in their own section, not on its rounds.
	if (kind !== 'rooms' && ON_CARDS.test(path)) return ROUND;
	const own = (['game.alignments', 'game.types', 'game.places'] as const).find((at) =>
		isWithin(path, at)
	);
	return own ?? (path.startsWith('game.') ? ROUND : undefined);
}

export function roundSections(designer: Designer, kind: RoundKind): DesignerSection[] {
	const section = sectionsBy(designer, (path) => sectionOf(path, kind));
	const teams = kind === 'ask' || kind === 'place' || kind === 'rooms';
	const rooms = kind === 'rooms';
	return [
		...(teams ? [section('game.alignments', t('table-designer.teams'), 'alignment')] : []),
		...(kind === 'quick'
			? []
			: [
					section(
						'game.types',
						t(rooms ? 'rooms-designer.cards' : 'table-designer.roles'),
						rooms ? 'copy' : 'tag'
					)
				]),
		...(kind === 'place' ? [section('game.places', t('round-designer.places'), 'glossary')] : []),
		section(ROUND, t(rooms ? 'rooms-designer.rounds' : 'round-designer.round'), 'timer')
	];
}

/** Picks the screen of the round that has the setting at `path`; false when none does. */
export function showScreen(designer: Designer, path: string): boolean {
	const { round } = designer;
	if (!round || sectionOf(path, round.kind) !== ROUND) return false;
	const plan = /^game\.rooms\.plans\[(\d+)\]/.exec(path)?.[1];
	if (plan) designer.plan = Number(plan);
	const screen = roundOf(designer.round ?? round).screens.find((s) => s.holds.test(path));
	if (screen) designer.screen = screen.id;
	return !!screen;
}
