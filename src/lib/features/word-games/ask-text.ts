/** What a game of questions' screens say of its roles and how a round ended, in its file's words. */
import type { AskTableView } from '#lib/core/word-games/ask-party.ts';
import { askRole, type AskRules } from '#lib/core/word-games/ask-rules.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** A role in a sentence: “the Insider”, “a Werewolf”. */
export function calledRole(rules: AskRules, id: string): string {
	const role = askRole(rules, id);
	return role.called ?? role.one;
}

/** The role looked for, in a sentence. */
export const sought = (rules: AskRules, { search }: AskTableView): string =>
	search ? calledRole(rules, search.seek) : '';

/** Those who name the one looked for, where that is a role: “Werewolves”. */
export const namedBy = (rules: AskRules, { search }: AskTableView): string =>
	search?.by === undefined ? '' : askRole(rules, search.by).many;

/** How the vote went, before who won: whom it named, or who got away. */
function voteText(rules: AskRules, table: AskTableView, { outcome, named, roles }: End): string {
	const { players, search } = table;
	if (!search) return '';
	const role = sought(rules, table);
	const name = named === undefined ? undefined : (players[named] ?? '');
	if (search.by !== undefined) {
		const many = namedBy(rules, table);
		if (name === undefined) return t('word-games.askOutcome.theyNamedNoOne', { many });
		return outcome === 'named'
			? t('word-games.askOutcome.theyNamed', { many, name, role })
			: t('word-games.askOutcome.theyMissed', { many, name, role });
	}
	if (outcome === 'named') return t('word-games.askOutcome.caught', { name: name ?? '', role });
	// Where one player alone had the role, the round's end says who it was.
	const held = roles.flatMap((r, seat) => (r === search.seek ? [players[seat] ?? ''] : []));
	const holder = held.length === 1 ? held[0] : undefined;
	if (name === undefined)
		return holder === undefined
			? t('word-games.askOutcome.noOne')
			: t('word-games.askOutcome.away', { name: holder, role });
	return holder === undefined
		? t('word-games.askOutcome.wrong', { name, role })
		: t('word-games.askOutcome.framed', { name, role, other: holder });
}

type End = NonNullable<AskTableView['end']>;

/** How the round ended, and the side that won it. */
export function askEndText(rules: AskRules, table: AskTableView): string {
	const { end, ranOut, word = '' } = table;
	if (!end) return '';
	if (end.outcome === 'lost')
		return ranOut === 'answers'
			? t('word-games.askOutcome.lostAnswers', { word })
			: t('word-games.askOutcome.lost', { word });
	const winLine = rules.alignments.find((side) => side.id === end.winner)?.winLine ?? '';
	return `${voteText(rules, table, end)} ${winLine}`.trim();
}
