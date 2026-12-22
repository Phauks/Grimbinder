/**
 * The Game designer's sections for a game of elections (Trevor, 2026-12-22: "Edit on the game's
 * own tracks"), in place of the board's parts, and which of them each of the file's problems is
 * shown in.
 */
import { splitIssue } from '#lib/core/modes/builder.ts';
import { ELECTION_GUIDE, type GuideField } from '#lib/core/modes/format-guide.ts';
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
import type { Designer } from '../designer.svelte.ts';
import type { DesignerSection } from '../designer-pieces.ts';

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

const within = (path: string, at: string) =>
	path === at || path.startsWith(`${at}.`) || path.startsWith(`${at}[`);

/** The section a problem at `path` belongs to; none for the file's own details. */
export function sectionOf(path: string): SectionId | undefined {
	if (WIN_PATHS.some((at) => within(path, at))) return 'game.wins';
	return (
		[
			'game.alignments',
			'game.types',
			'game.setup',
			'game.election.policies',
			'game.election.quests',
			'game.election'
		] as const
	).find((at) => within(path, at));
}

export function electionSections(designer: Designer): DesignerSection[] {
	const section = (id: SectionId, label: string, icon: IconSlot): DesignerSection => ({
		id,
		label,
		icon,
		problems: designer.shownIssues.filter((i) => sectionOf(splitIssue(i).path) === id).length
	});
	return [
		section('game.alignments', t('election-designer.teams'), 'alignment'),
		section('game.types', t('election-designer.roles'), 'tag'),
		section('game.setup', t('election-designer.dealing'), 'deal'),
		section('game.election', t('election-designer.rounds'), 'nominator'),
		designer.electionParts.election.quests
			? section('game.election.quests', t('election-designer.quests'), 'copy')
			: section('game.election.policies', t('election-designer.tracks'), 'copy'),
		section('game.wins', t('election-designer.wins'), 'achievement')
	];
}

/** The settings of one of the file's objects, as its reader lists them. */
export const fieldsAt = (path: string): readonly GuideField[] =>
	ELECTION_GUIDE.find((object) => object.path === path)?.fields ?? [];

/** One setting of one of the file's objects; a name the format doesn't have is a bug here. */
export function fieldAt(path: string, name: string): GuideField {
	const field = fieldsAt(path).find((f) => f.name === name);
	if (!field) throw new Error(`no setting ${path}.${name}`);
	return field;
}

/** The game's teams, roles or cards as a drop-down lists them. */
export const teamChoices = (game: ElectionParts) =>
	game.alignments.map(({ id, name }) => ({ value: id, label: name || id }));
export const roleChoices = (game: ElectionParts) =>
	game.types.map(({ id, one }) => ({ value: id, label: one || id }));
