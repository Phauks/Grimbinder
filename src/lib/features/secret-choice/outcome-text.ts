import { type SecretOutcome } from '#lib/core/secret-choice/outcome.ts';
import type { Chooser, SecretChoiceRule } from '#lib/core/secret-choice/types.ts';
import { slot } from '#lib/features/characters/slots.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** What one pick reads as: an option's name or the number; a player's is a badge, drawn apart. */
export const pickName = (rule: SecretChoiceRule, pick: string): string =>
	rule.options?.find((o) => o.id === pick)?.name ?? pick;

/**
 * What came of it, in a few words: who or what won, whose names fill its slots (Sentence), and
 * why under it.
 */
export function outcomeText(
	rule: SecretChoiceRule,
	{ winners, won, beat, draw, byHand }: SecretOutcome
): { title: string; winners: readonly Chooser[]; why?: string } {
	if (draw) return { title: t('secret-choice.draw'), winners: [] };
	if (rule.wins === 'most' && won !== undefined && !winners.length) {
		const who = rule.from === 'player' ? slot(won) : pickName(rule, won);
		return {
			title: t('secret-choice.wins', { who }),
			winners: [],
			why: t('secret-choice.why.most')
		};
	}
	if (!winners.length) return { title: t('secret-choice.all'), winners: [] };
	const who = winners.map((w) => slot(w)).join(' ');
	const title = t(winners.length === 1 ? 'secret-choice.wins' : 'secret-choice.win', { who });
	if (byHand || rule.wins === 'most' || rule.wins === 'nobody') return { title, winners };
	if (rule.wins !== 'beats') return { title, winners, why: t(`secret-choice.why.${rule.wins}`) };
	if (won === undefined || beat === undefined) return { title, winners };
	const loser = pickName(rule, beat).toLocaleLowerCase();
	return { title, winners, why: t('secret-choice.beats', { winner: pickName(rule, won), loser }) };
}
