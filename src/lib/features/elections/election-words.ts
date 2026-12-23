/**
 * An election game's words on screen: its own (roles, cards, offices) from its data file, and
 * the app's around them from the catalog.
 */
import type { Power } from '#lib/core/elections/rules.ts';
import type { TableView } from '#lib/core/elections/game.ts';
import { teamTone, type TeamTone } from '#lib/core/data/character-type.ts';
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import { cardsOf, roleOf, teamOf, type ElectionRules } from '#lib/core/elections/rules.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

export const roleName = (rules: ElectionParts, id: string): string => roleOf(rules, id)?.one ?? id;

export const teamName = (rules: ElectionParts, id: string): string => teamOf(rules, id)?.name ?? id;

export const cardName = (rules: ElectionParts, id: string): string =>
	cardsOf(rules).find((c) => c.id === id)?.name ?? id;

/** The colour of the side a card or role is on. */
export function sideOfCard(rules: ElectionParts, card: string): TeamTone | undefined {
	return teamTone(cardsOf(rules).find((c) => c.id === card)?.alignment, rules);
}

export function sideOfRole(rules: ElectionParts, role: string): TeamTone | undefined {
	return teamTone(roleOf(rules, role)?.alignment, rules);
}

/** A nominated seat's mark: the game's short word for the partner, or its name. */
export const partnerMark = ({ election: { words } }: ElectionRules): string =>
	words.partnerShort ?? words.partner;

/** The round's name: the quest being played, or the government's number. */
export function roundName(rules: ElectionRules, table: TableView): string {
	const played = table.quests.filter((q) => q.result).length;
	const number = table.quests.length ? Math.min(played + 1, table.quests.length) : table.round;
	return rules.election.words.round.replace('{number}', String(number));
}

/** What the game calls its quests together, over their track, or the app's word. */
export const questsName = ({ election: { words } }: ElectionParts): string =>
	words.quests || t('elections.quests');

/** The game's word for each power, where it has one. */
const POWER_WORDS = {
	investigate: 'investigate',
	'special-election': 'specialElection',
	peek: 'peek',
	execute: 'execute'
} as const;

/** A power's name: the game's own, or the app's. */
export const powerName = ({ election: { words } }: ElectionParts, power: Power): string =>
	words[POWER_WORDS[power]] || t(`elections.power.${power}`);

/** The words on a power's button: the game's own name for it, or the app's. */
export const powerButton = ({ election: { words } }: ElectionParts, power: Power): string =>
	(power !== 'peek' && words[POWER_WORDS[power]]) || t(`elections.powerButton.${power}`);

/** What happened to a player the power to kill was used on. */
export const executedWord = ({ election: { words } }: ElectionParts): string =>
	words.executed || t('elections.executed');
