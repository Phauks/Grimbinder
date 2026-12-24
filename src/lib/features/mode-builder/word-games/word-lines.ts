/**
 * A secret word game in words, in its own names for its roles: what its cards hold, how a side
 * wins, and the steps and checks of its tests (`test-lines.ts` has a board game's).
 */
import type { WordParts } from '#lib/core/data/ruleset/read-word.ts';
import type { EntryValues } from '#lib/core/item-tests/entry-forms.ts';
import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
import type { WordFormId } from '#lib/core/item-tests/word-forms.ts';
import type { ClueOutcome, CluePhase } from '#lib/core/word-games/clues.ts';
import { oddRoles, type WordRole } from '#lib/core/word-games/rules.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { TestTable } from '../test-table.ts';
import { countOf, probeLine, seatName } from '../test-words.ts';

/** Who sees the word, and what the others see. */
export function dealLine(game: WordParts): string {
	const odd = oddRoles(game);
	const near = odd.some((role) => role.card === 'near');
	const none = odd.some((role) => role.card === 'none');
	if (near) return t(none ? 'word-designer.flow.dealBoth' : 'word-designer.flow.dealNear');
	const [only] = odd;
	return t(
		odd.length === 1 && (only.count?.most ?? 1) === 1
			? 'word-designer.flow.dealOne'
			: 'word-designer.flow.dealNone'
	);
}

/** How a side wins, in a line; nothing for a side no role is on. */
export function winLine(game: WordParts, team: string): string {
	const once = game.vote.until === 'once';
	const rest = game.types.find((role) => role.rest);
	const odd = oddRoles(game);
	const own = odd.filter((role) => role.alignment === team);
	const ways: string[] = [];
	if (rest?.alignment === team)
		ways.push(
			once && odd[0]
				? t('word-designer.when.caught', { role: odd[0].one })
				: t('word-designer.when.onlyLeft', { roles: rest.many })
		);
	if (own.length)
		ways.push(
			once
				? t('word-designer.when.missed')
				: t('word-designer.when.oneLeft', { role: rest?.one ?? '' })
		);
	if (own.some((role) => role.guess)) ways.push(t('word-designer.when.guessed'));
	return ways.length
		? t('word-designer.win', { ways: intl.list(ways, { type: 'disjunction' }) })
		: '';
}

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const listed = (names: string[]) => (names.length ? intl.list(names) : t('common.none'));
const outcome = (value: unknown) => t(`word-designer.option.${value as ClueOutcome}`);
const phase = (value: unknown) => t(`word-designer.option.${value as CluePhase}`);

/** One step or check of a test. */
export function wordLine(
	id: WordFormId,
	v: EntryValues,
	test: AnyItemTest,
	table: TestTable
): string {
	const seat = seatName(v.seat ?? v[id], test);
	const word = String(v.word ?? v[id]);
	switch (id) {
		case 'looked':
		case 'goesOn':
		case 'nextRound':
			return t(`word-designer.step.${id}`);
		case 'clues':
			return v.clues === undefined
				? t('word-designer.step.allClues')
				: t('word-designer.step.clues', { count: Number(v.clues) });
		case 'votedFor':
			return v.votedFor === undefined
				? t('word-designer.step.tied')
				: t('word-designer.step.votedFor', { seat });
		case 'votes':
			return t('word-designer.step.votes', {
				votes: listed(
					listOf(v.votes).flatMap((other, i) =>
						other === null
							? []
							: [
									t('word-designer.step.vote', {
										seat: seatName(i, test),
										other: seatName(other, test)
									})
								]
					)
				)
			});
		case 'guesses':
		case 'writes':
			return t(`word-designer.step.${id}`, { word });
		case 'marked':
			return t(v.right ? 'word-designer.step.right' : 'word-designer.step.wrong');
		case 'opens':
			return t('word-designer.step.opens', { seat });
		case 'rounds':
			return t('word-designer.step.rounds', { count: Number(v.rounds) });
		case 'grid':
			return t('word-designer.step.grid', { words: listed(listOf(v.grid).map(String)) });
		case 'points':
			return t('word-designer.step.points', {
				points: listed(
					listOf(v.points).map((points, i) =>
						t('word-designer.step.point', { seat: seatName(i, test), points: String(points) })
					)
				)
			});
		case 'ends':
			return t('word-designer.check.ends', { outcome: outcome(v.outcome) });
		case 'isNow':
			return t('word-designer.check.isNow', { phase: phase(v.phase) });
		case 'seatWins':
			return t('word-designer.check.seatWins', { seats: seat });
		case 'clueFrom':
			return t('word-designer.check.clueFrom', { seat });
		case 'seesWord':
			return t('word-designer.check.seesWord', { seat, word });
		case 'seesRole':
			return t('word-designer.check.seesRole', { seat, role: roleName(v.type, table) });
		case 'hasPoints':
			return t('word-designer.check.hasPoints', { seat, count: Number(v.count) });
		case 'deals':
			return t('modes.tests.check.deals', {
				players: String(v.players),
				dealt: countOf(v.type, v.count, table)
			});
		case 'probe':
			return probeLine(v, test);
	}
}

const roleName = (id: unknown, table: TestTable): string =>
	table.ruleset.types.find((role) => role.id === id)?.one || String(id);

/** What a failed check got, in words, where it has more to say than its value. */
export function wordGot(
	id: string,
	got: unknown,
	test: AnyItemTest,
	table: TestTable
): string | undefined {
	switch (id) {
		case 'ends':
			return typeof got === 'string' ? outcome(got) : undefined;
		case 'isNow':
			return typeof got === 'string' ? phase(got) : undefined;
		case 'seatWins':
			return Array.isArray(got)
				? t('word-designer.check.seatWins', { seats: listed(got.map((s) => seatName(s, test))) })
				: undefined;
		case 'clueFrom':
			return typeof got === 'number' ? seatName(got, test) : undefined;
		case 'seesRole':
			return typeof got === 'string' ? roleName(got, table) : undefined;
	}
}

/** How many players hold a role’s card. */
export function holders({ rest, count }: WordRole): string {
	if (rest) return t('word-designer.everyoneElse');
	if (!count) return t('word-designer.holders', { count: 1 });
	if (count.least === 0) return t('word-designer.upTo', { count: count.most });
	if (count.least === count.most) return t('word-designer.holders', { count: count.most });
	return t('word-designer.fromTo', { least: count.least, most: count.most });
}
