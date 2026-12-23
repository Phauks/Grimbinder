/** What a secret word game's screens say of its roles and how a round ended, in its file's words. */
import type { ClueTableView } from '#lib/core/word-games/clues-party.ts';
import { called, oddRoles, restOf, roleOf, type WordRules } from '#lib/core/word-games/rules.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The role the table is after, in a sentence: “the Imposter”. */
export const wanted = (rules: WordRules): string => called(oddRoles(rules)[0]);

/** What a side says when it wins, or nothing. */
const winLine = (rules: WordRules, role: { alignment: string }): string =>
	rules.alignments.find((side) => side.id === role.alignment)?.winLine ?? '';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Who a counted vote put out, and what they were. */
export const outText = (rules: WordRules, { players, out }: ClueTableView): string =>
	out
		? t('word-games.wasRole', {
				name: players[out.seat] ?? '',
				role: called(roleOf(rules, out.role))
			})
		: t('word-games.noOneOut');

/** How the round ended: the one the vote was after, or the side that won it. */
export function endText(rules: WordRules, { players, out, end }: ClueTableView): string {
	if (!end) return '';
	const odd = oddRoles(rules);
	if (rules.vote.until === 'won') {
		if (end.outcome === 'guessed' && out)
			return t('word-games.guessedAndWins', { role: capital(called(roleOf(rules, out.role))) });
		return winLine(rules, end.outcome === 'caught' ? restOf(rules) : odd[0]);
	}
	const name = players[end.roles.indexOf(odd[0].id)] ?? '';
	switch (end.outcome) {
		case 'escaped':
			return t('word-games.outcome.escaped', { name, role: wanted(rules) });
		case 'guessed':
			return t('word-games.outcome.guessed', { name });
		case 'caught':
			return `${t('word-games.outcome.caught', { name })} ${winLine(rules, restOf(rules))}`.trim();
	}
}
