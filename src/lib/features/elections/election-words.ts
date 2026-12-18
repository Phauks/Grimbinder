/**
 * An election game's words on screen: its own (roles, cards, offices) from its data file, and
 * the app's around them from the catalog.
 */
import type { Power } from '#lib/core/elections/rules.ts';
import { roleOf, teamOf, type ElectionRules } from '#lib/core/elections/rules.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

export const roleName = (rules: ElectionRules, id: string): string => roleOf(rules, id)?.name ?? id;

export const teamName = (rules: ElectionRules, id: string): string => teamOf(rules, id)?.name ?? id;

export const cardName = (rules: ElectionRules, id: string): string =>
	rules.policies.cards.find((c) => c.id === id)?.name ?? id;

/** A card's or role's side, for its colour: good or evil. */
export function sideOfCard(rules: ElectionRules, card: string): 'good' | 'evil' | undefined {
	const team = rules.policies.cards.find((c) => c.id === card)?.team;
	return team ? teamOf(rules, team)?.side : undefined;
}

export function sideOfRole(rules: ElectionRules, role: string): 'good' | 'evil' | undefined {
	const team = roleOf(rules, role)?.team;
	return team ? teamOf(rules, team)?.side : undefined;
}

export const roundName = (rules: ElectionRules, round: number): string =>
	rules.words.round.replace('{number}', String(round));

export const powerName = (power: Power): string => t(`elections.power.${power}`);
