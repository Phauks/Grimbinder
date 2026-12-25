import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import type { ElectionFormId } from '#lib/core/item-tests/election-forms.ts';
import type { EntryValues } from '#lib/core/item-tests/entry-forms.ts';
import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
import { cardName } from '#lib/features/elections/election-words.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { TestTable } from '../test-table.ts';
import { countOf, probeLine, seatName, teamName } from '../test-words.ts';

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const listed = (names: string[]) => (names.length ? intl.list(names) : t('common.none'));

/**
 * One step or check of a game of elections' test in words, in the game's own names for its
 * offices and cards (`test-lines.ts` has a board game's).
 */
export function electionLine(
	id: ElectionFormId,
	v: EntryValues,
	test: AnyItemTest,
	table: TestTable,
	game: ElectionParts
): string {
	const { leader } = game.election.words;
	const seat = seatName(v.seat, test);
	const card = cardName(game, String(v.card));
	const seats = (of: unknown) => listed(listOf(of).map((s) => seatName(s, test)));
	const cards = (of: unknown) => listed(listOf(of).map((c) => cardName(game, String(c))));
	switch (id) {
		case 'elect':
			return t('election-designer.step.elect', { seats: seats(v.elected) });
		case 'nominate':
			return t('election-designer.step.nominate', { leader, seats: seats(v.nominated) });
		case 'votes':
			return t('election-designer.step.votes', { seats: seats(v.voters) });
		case 'discard':
			return t('election-designer.step.discard', { leader, card });
		case 'enact':
			return t('election-designer.step.enact', { card });
		case 'plays':
			return t('election-designer.step.plays', { cards: cards(v.played) });
		case 'power':
			return v.target === undefined
				? t('election-designer.step.power', { leader })
				: t('election-designer.step.powerOn', { leader, seat: seatName(v.target, test) });
		case 'veto':
			return t('election-designer.step.veto');
		case 'vetoAnswer':
			return t(`election-designer.step.${v.agree === true ? 'vetoYes' : 'vetoNo'}`, { leader });
		case 'name':
		case 'leader':
			return t(`election-designer.step.${id}`, { seat });
		case 'deck':
			return t('election-designer.step.deck', { cards: cards(v.top) });
		case 'enacted': {
			const counts = Object.entries((v.counts ?? {}) as Record<string, number>).map(([of, count]) =>
				t('modes.tests.check.dealt', { count: String(count), type: cardName(game, of) })
			);
			return t('election-designer.step.enacted', { cards: listed(counts) });
		}
		case 'wins':
			return t('modes.tests.check.wins', { team: teamName(v.team, table) });
		case 'goesOn':
			return t('modes.tests.check.goesOn');
		case 'onTrack':
			return t('election-designer.check.onTrack', { card, count: String(v.count) });
		case 'failed':
			return t('election-designer.check.failed', { count: String(v.count) });
		case 'leads':
			return t('election-designer.check.leads', { seat });
		case 'deals':
			return t('modes.tests.check.deals', {
				players: String(v.players),
				dealt: countOf(v.type, v.count, table)
			});
		case 'probe':
			return probeLine(v, test);
	}
}
