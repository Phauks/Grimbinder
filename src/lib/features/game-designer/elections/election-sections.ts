/**
 * The Game designer's sections for a game of elections (Trevor, 2026-12-22: "Edit on the game's
 * own tracks"), in place of the board's parts, and which of them each of the file's problems is
 * shown in.
 */
import { t } from '#lib/i18n/locale.svelte.ts';
import type { Designer } from '../designer.svelte.ts';
import type { DesignerSection } from '../designer-pieces.ts';
import { isWithin, sectionsBy } from '../table/table-fields.ts';

/** `game.wins` is no part of the file: how a team wins is written across the others. */
type SectionId =
	| 'game.alignments'
	| 'game.types'
	| 'game.setup'
	| 'game.election'
	| 'game.election.policies'
	| 'game.election.quests'
	| 'game.wins';

/** The settings shown under Ways to win, wherever the file keeps them. */
const WIN_PATHS = [
	'game.election.failLimitWins',
	'game.election.policies.electedWin',
	'game.election.policies.killedWin',
	'game.election.quests.wins',
	'game.election.quests.lastChance'
];

/** The section a problem at `path` belongs to; none for the file's own details. */
export function sectionOf(path: string): SectionId | undefined {
	if (WIN_PATHS.some((at) => isWithin(path, at))) return 'game.wins';
	return (
		[
			'game.alignments',
			'game.types',
			'game.setup',
			'game.election.policies',
			'game.election.quests',
			'game.election'
		] as const
	).find((at) => isWithin(path, at));
}

export function electionSections(designer: Designer): DesignerSection[] {
	const section = sectionsBy(designer, sectionOf);
	return [
		section('game.alignments', t('table-designer.teams'), 'alignment'),
		section('game.types', t('table-designer.roles'), 'tag'),
		section('game.setup', t('table-designer.dealing'), 'deal'),
		section('game.election', t('election-designer.rounds'), 'nominator'),
		designer.electionParts.election.quests
			? section('game.election.quests', t('election-designer.quests'), 'copy')
			: section('game.election.policies', t('election-designer.tracks'), 'copy'),
		section('game.wins', t('table-designer.wins'), 'achievement')
	];
}
