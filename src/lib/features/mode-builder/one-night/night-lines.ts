/**
 * A one night game in words, in its own names for its roles: what each role does in the night,
 * how a team or role wins, and the steps and checks of its tests (`test-lines.ts` has a board
 * game's).
 */
import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
import type { EntryValues } from '#lib/core/item-tests/entry-forms.ts';
import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
import type { NightFormId } from '#lib/core/item-tests/night-forms.ts';
import { conditionOf, type Condition, type Wake } from '#lib/core/one-night/edit.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { TestTable } from '../test-table.ts';
import { countOf, probeLine, seatName, teamName } from '../test-words.ts';

/** A role's name, or its id while the game has no such role. */
export const roleName = ({ types }: NightParts, id: string): string =>
	types.find((role) => role.id === id)?.one || id;
const roleNames = ({ types }: NightParts, id: string): string =>
	types.find((role) => role.id === id)?.many || id;

/** What a role does when it wakes, in a line. */
export function wakeLine(game: NightParts, wake: Wake): string {
	if (wake.copies) return t('night-designer.does.copies');
	const { sees = [], look, alone, swap, ownCard } = wake;
	const others = sees.filter((id) => id !== wake.role).map((id) => roleNames(game, id));
	const does: string[] = [];
	if (sees.includes(wake.role)) does.push(t('night-designer.does.seesOwn'));
	if (others.length) does.push(t('night-designer.does.sees', { roles: intl.list(others) }));
	if (look?.player && look.centre)
		does.push(t('night-designer.does.lookEither', { count: look.centre }));
	else if (look?.player) does.push(t('night-designer.does.lookPlayer'));
	else if (look?.centre) does.push(t('night-designer.does.lookCentre', { count: look.centre }));
	if (alone) does.push(t('night-designer.does.alone', { count: alone }));
	if (swap?.with === 'player') does.push(t('night-designer.does.swapPlayer'));
	if (swap?.with === 'centre') does.push(t('night-designer.does.swapCentre'));
	if (swap?.with === 'two-others') does.push(t('night-designer.does.swapOthers'));
	if (ownCard) does.push(t('night-designer.does.ownCard'));
	return does.join('. ') || t('night-designer.does.nothing');
}

/** Every way a team or role wins, in a line; nothing for one with none. */
export function winLine(
	game: NightParts,
	ways: readonly (readonly Condition[])[] | undefined
): string {
	if (!ways?.length) return '';
	const each = ways.map((way) =>
		intl.list(
			way.map((condition) => {
				const { kind, role = '' } = conditionOf(condition);
				return t(`night-designer.when.${kind}`, { role: roleName(game, role) });
			})
		)
	);
	return t('night-designer.win', { ways: intl.list(each, { type: 'disjunction' }) });
}

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const listed = (names: string[]) => (names.length ? intl.list(names) : t('common.none'));

/** One step or check of a test. */
export function nightLine(
	id: NightFormId,
	v: EntryValues,
	test: AnyItemTest,
	table: TestTable,
	game: NightParts
): string {
	const seats = test.cast?.length ?? 0;
	/** A seat, or a card in the centre: by the test's name for it, or by its place after them. */
	const place = (ref: unknown) => {
		const centre =
			typeof ref === 'number' && ref >= seats
				? ref - seats
				: /^centre-(\d+)$/.exec(String(ref))?.[1];
		return centre === undefined
			? seatName(ref, test)
			: t('one-night.centre', { number: Number(centre) + 1 });
	};
	const places = (refs: unknown) => listed(listOf(refs).map(place));
	const role = (of: unknown) => roleName(game, String(of));
	const by = place(v.by);
	const seat = place(v.seat);
	const each = (of: unknown, line: (value: unknown, seat: string) => string) =>
		listed(listOf(of).map((value, i) => line(value, seatName(i, test))));
	switch (id) {
		case 'centre':
			return t('night-designer.step.centre', { cards: listed(listOf(v.centre).map(role)) });
		case 'copies':
		case 'peeks':
			return t(`night-designer.step.${id}`, { seat: by, other: seat });
		case 'swaps':
		case 'looks':
			return t(`night-designer.step.${id}`, { seat: by, cards: places(v.cards) });
		case 'dice':
			return t('night-designer.step.dice', {
				rolls: each(v.rolls, (roll, name) =>
					t('night-designer.step.roll', { seat: name, roll: [roll].flat().join(' + ') })
				)
			});
		case 'wakes':
			return t('night-designer.step.wakes', {
				seat: by,
				hour: t('one-night.hour', { hour: Number(v.hour) })
			});
		case 'follows':
			return t('night-designer.step.follows', { seat: by, seats: places(v.seats) });
		case 'learn':
		case 'day':
			return t(`night-designer.step.${id}`);
		case 'votedOut':
			return t('night-designer.step.votedOut', { seats: places(v.votedOut) });
		case 'votes':
			return t('night-designer.step.votes', {
				votes: each(v.votes, (other, name) =>
					t('night-designer.step.vote', { seat: name, other: place(other) })
				)
			});
		case 'takes':
			return t('night-designer.step.takes', { seat });
		case 'wins':
			return t('modes.tests.check.wins', { team: teamName(v.team, table) });
		case 'seatWins':
		case 'dies':
		case 'mostVotes':
			return t(`night-designer.check.${id}`, { seats: seat });
		case 'noWinner':
			return t('night-designer.check.noWinner');
		case 'holds':
			return t('night-designer.check.holds', { seat, role: role(v.type) });
		case 'canDeal': {
			const cards = Object.entries((v.counts ?? {}) as Record<string, number>).map(([of, count]) =>
				countOf(of, count, table)
			);
			return t('night-designer.check.canDeal', {
				players: String(v.players),
				cards: listed(cards)
			});
		}
		case 'deals':
			return t('modes.tests.check.deals', {
				players: String(v.players),
				dealt: countOf(v.type, v.count, table)
			});
		case 'probe':
			return probeLine(v, test);
	}
}

/** What a failed check got, in words, where it has more to say than its value. */
export function nightGot(
	id: string,
	got: unknown,
	test: AnyItemTest,
	table: TestTable,
	game: NightParts
): string | undefined {
	switch (id) {
		case 'wins':
			return Array.isArray(got)
				? listed(got.map((team) => t('modes.tests.check.wins', { team: teamName(team, table) })))
				: undefined;
		case 'seatWins':
		case 'dies':
		case 'mostVotes':
			return Array.isArray(got)
				? t(`night-designer.check.${id}`, { seats: listed(got.map((s) => seatName(s, test))) })
				: undefined;
		case 'noWinner':
			return Array.isArray(got)
				? t('night-designer.check.seatWins', { seats: listed(got.map((s) => seatName(s, test))) })
				: undefined;
		case 'holds':
			return typeof got === 'string' ? roleName(game, got) : undefined;
		case 'canDeal':
			return typeof got === 'string' ? got : undefined;
	}
}
