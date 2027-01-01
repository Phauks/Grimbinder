/**
 * The steps and checks of the tests of a game played a round at a time, in words
 * (`test-lines.ts` has a board game's): games of questions, places, quick guesses, made-up
 * answers and two rooms.
 */
import type { AskFormId } from '#lib/core/item-tests/ask-forms.ts';
import type { BluffFormId } from '#lib/core/item-tests/bluff-forms.ts';
import type { EntryValues } from '#lib/core/item-tests/entry-forms.ts';
import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
import type { PlaceFormId } from '#lib/core/item-tests/place-forms.ts';
import type { QuickFormId } from '#lib/core/item-tests/quick-forms.ts';
import type { TrickFormId } from '#lib/core/item-tests/trick-forms.ts';
import type { RoomsFormId } from '#lib/core/item-tests/rooms-forms.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { english } from '#lib/i18n/english.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';
import type { TestTable } from '../test-table.ts';
import { countOf, probeLine, seatName, teamName } from '../test-words.ts';
import { roomsLine } from './rooms-lines.ts';
import type { RoundKind } from './round-games.ts';

/** Each kind's own names, their start written out so the build finds them (`labels.ts`). */
const NAMES = {
	ask: {
		form: (id: string) => `ask-tests.form.${id}`,
		field: (id: string) => `ask-tests.field.${id}`,
		option: (id: string) => `ask-tests.option.${id}`
	},
	place: {
		form: (id: string) => `place-tests.form.${id}`,
		field: (id: string) => `place-tests.field.${id}`,
		option: (id: string) => `place-tests.option.${id}`
	},
	quick: {
		form: (id: string) => `quick-tests.form.${id}`,
		field: (id: string) => `quick-tests.field.${id}`,
		option: (id: string) => `quick-tests.option.${id}`
	},
	bluff: {
		form: (id: string) => `bluff-tests.form.${id}`,
		field: (id: string) => `bluff-tests.field.${id}`,
		option: (id: string) => `bluff-tests.option.${id}`
	},
	trick: {
		form: (id: string) => `trick-tests.form.${id}`,
		field: (id: string) => `trick-tests.field.${id}`,
		option: (id: string) => `trick-tests.option.${id}`
	},
	rooms: {
		form: (id: string) => `rooms-tests.form.${id}`,
		field: (id: string) => `rooms-tests.field.${id}`,
		option: (id: string) => `rooms-tests.option.${id}`
	}
} as const satisfies Record<RoundKind, unknown>;

/** The key of a form's, question's or answer's name; it may have none of its own kind. */
export const roundKey = (kind: RoundKind, of: 'form' | 'field' | 'option', id: string): string =>
	NAMES[kind][of](id);

/** A form's name, or an answer's. */
export function roundName(kind: RoundKind, of: 'form' | 'option', id: unknown): string {
	const key = roundKey(kind, of, String(id));
	return key in english ? t(key as PlainMessageKey) : String(id);
}

const listed = (names: readonly string[]) =>
	names.length ? intl.list([...names]) : t('common.none');
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** What each player says, those who don't left out. */
const sayings = (value: unknown, line: (said: unknown, seat: number) => string) =>
	listed(listOf(value).flatMap((said, seat) => (said === null ? [] : [line(said, seat)])));

export function roundLine(
	kind: RoundKind,
	id: string,
	v: EntryValues,
	test: AnyItemTest,
	table: TestTable
): string {
	if (id === 'probe') return probeLine(v, test);
	switch (kind) {
		case 'ask':
			return askLine(id as AskFormId, v, test, table);
		case 'place':
			return placeLine(id as PlaceFormId, v, test);
		case 'quick':
			return quickLine(id as QuickFormId, v, test);
		case 'bluff':
			return bluffLine(id as BluffFormId, v, test);
		case 'trick':
			return trickLine(id as TrickFormId, v, test);
		case 'rooms':
			return roomsLine(id as RoomsFormId, v, test, table, (of) => roundName(kind, 'option', of));
	}
}

const yesNo = (value: unknown, test: AnyItemTest) =>
	sayings(value, (said, seat) =>
		t('round-tests.judged', {
			seat: seatName(seat, test),
			answer: t(said ? 'round-tests.yes' : 'round-tests.no')
		})
	);

function askLine(id: AskFormId, v: EntryValues, test: AnyItemTest, table: TestTable): string {
	const seat = seatName(v.seat ?? v[id], test);
	switch (id) {
		case 'answerer':
		case 'decides':
			return t(`ask-tests.step.${id}`, { seat });
		case 'looked':
		case 'timeUp':
		case 'nextRound':
			return t(`ask-tests.step.${id}`);
		case 'answers':
			return t('ask-tests.step.answers', {
				answers: listed(listOf(v.answers).map((answer) => roundName('ask', 'option', answer)))
			});
		case 'left':
			return t('ask-tests.step.left', { count: Number(v.left) });
		case 'found':
			return v.found === undefined
				? t('ask-tests.step.found')
				: t('ask-tests.step.foundBy', { seat });
		case 'judged':
			return t('ask-tests.step.judged', { votes: yesNo(v.judged, test) });
		case 'votes':
			return t('ask-tests.step.votes', {
				votes: sayings(v.votes, (other, by) =>
					t('round-tests.voteFor', { seat: seatName(by, test), other: seatName(other, test) })
				)
			});
		case 'ends':
			return t('ask-tests.check.ends', { outcome: roundName('ask', 'option', v.outcome) });
		case 'sideWins':
			return t('ask-tests.check.sideWins', { team: teamName(v.team, table) });
		case 'seatWins':
		case 'mayName':
			return t(`ask-tests.check.${id}`, { seats: seat });
		case 'isNamed':
		case 'answersNow':
			return t(`ask-tests.check.${id}`, { seat });
		case 'isNow':
			return t('ask-tests.check.isNow', { phase: roundName('ask', 'option', v.phase) });
		case 'seesWord':
			return t('ask-tests.check.seesWord', { seat, word: String(v.word) });
		case 'seesRole':
			return t('ask-tests.check.seesRole', {
				seat,
				role: table.ruleset.types.find((role) => role.id === v.type)?.one || String(v.type)
			});
		case 'deals':
			return t('modes.tests.check.deals', {
				players: String(v.players),
				dealt: countOf(v.type, v.count, table)
			});
		case 'probe':
			return probeLine(v, test);
	}
}

function placeLine(id: PlaceFormId, v: EntryValues, test: AnyItemTest): string {
	const seat = seatName(v.seat ?? v[id], test);
	switch (id) {
		case 'looked':
		case 'timeUp':
		case 'passes':
		case 'nextRound':
			return t(`place-tests.step.${id}`);
		case 'answered':
			return t('place-tests.step.answered', { seat });
		case 'accuses':
			return t('place-tests.step.accuses', {
				by: seatName(v.by, test),
				accused: seatName(v.accused, test)
			});
		case 'votes':
			return t('place-tests.step.votes', { votes: yesNo(v.agree, test) });
		case 'names':
			return t('place-tests.step.names', { place: String(v.place) });
		case 'ends':
			return t('place-tests.check.ends', { outcome: roundName('place', 'option', v.outcome) });
		case 'seatWins':
		case 'mayAsk':
		case 'mayAccuse':
			return t(`place-tests.check.${id}`, { seats: seat });
		case 'hasPoints':
			return t('place-tests.check.hasPoints', { seat, count: Number(v.count) });
		case 'isNow':
			return t('place-tests.check.isNow', { phase: roundName('place', 'option', v.phase) });
		case 'asksNow':
			return t('place-tests.check.asksNow', { seat });
		case 'seesPlace':
			return t('place-tests.check.seesPlace', { seat, place: String(v.place) });
		case 'canPlay':
			return t(v.can ? 'place-tests.check.canPlay' : 'place-tests.check.cannotPlay', {
				count: String(v.players)
			});
		case 'probe':
			return probeLine(v, test);
	}
}

function quickLine(id: QuickFormId, v: EntryValues, test: AnyItemTest): string {
	const seat = seatName(v.seat, test);
	switch (id) {
		case 'ready':
		case 'got':
		case 'passes':
		case 'timeUp':
		case 'nextTurn':
		case 'goesOn':
		case 'nextRound':
			return t(`quick-tests.step.${id}`);
		case 'marks':
			return t('quick-tests.step.marks', { number: String(v.marks) });
		case 'hasPoints':
			return t('quick-tests.check.hasPoints', { seat, count: Number(v.count) });
		case 'leads':
			return t('quick-tests.check.leads', { seats: seat });
		case 'guessesNow':
			return t('quick-tests.check.guessesNow', { seat });
		case 'gotWords':
		case 'passedWords':
			return t(`quick-tests.check.${id}`, { count: Number(v.count) });
		case 'isNow':
			return t('quick-tests.check.isNow', { phase: roundName('quick', 'option', v.phase) });
		case 'seesWord':
			return t('quick-tests.check.seesWord', { seat, word: String(v.word) });
		case 'canPlay':
			return t(v.can ? 'quick-tests.check.canPlay' : 'quick-tests.check.cannotPlay', {
				count: String(v.players)
			});
		case 'probe':
			return probeLine(v, test);
	}
}

function trickLine(id: TrickFormId, v: EntryValues, test: AnyItemTest): string {
	const seat = seatName(v.seat, test);
	const card = String(v.card ?? '');
	const words = (value: unknown) => listed(listOf(value).map(String));
	switch (id) {
		case 'taken':
		case 'nextRound':
		case 'goesOn':
			return t(`trick-tests.step.${id}`);
		case 'plays':
			return t('trick-tests.step.plays', { cards: words(v.plays) });
		case 'deals':
		case 'passes':
			return t(`trick-tests.step.${id}`, {
				cards: sayings(v[id], (said, at) =>
					t('trick-tests.hand', { seat: seatName(at, test), cards: words(said) })
				)
			});
		case 'roundCard':
			return t('trick-tests.step.roundCard', { card: String(v.roundCard) });
		case 'powers':
			return t('trick-tests.step.powers', {
				powers: sayings(v.powers, (said, at) =>
					t('trick-tests.hand', { seat: seatName(at, test), cards: String(said) })
				)
			});
		case 'playsWithPower':
			return t('trick-tests.step.playsWithPower', { card });
		case 'trades':
			return t('trick-tests.step.trades', { card, wanted: String(v.wanted) });
		case 'usesPower':
			return t('trick-tests.step.usesPower', { seat });
		case 'takes':
		case 'seatWins':
		case 'isTurn':
			return t(`trick-tests.check.${id}`, { seat });
		case 'hasPoints':
			return t('trick-tests.check.hasPoints', { seat, count: Number(v.count) });
		case 'mayPlay':
			return t(v.can ? 'trick-tests.check.mayPlay' : 'trick-tests.check.mayNotPlay', {
				seat,
				card
			});
		case 'isNow':
			return t('trick-tests.check.isNow', { phase: roundName('trick', 'option', v.phase) });
		case 'canPlay':
			return t(v.can ? 'trick-tests.check.canPlay' : 'trick-tests.check.cannotPlay', {
				count: String(v.players)
			});
		case 'probe':
			return probeLine(v, test);
	}
}

function bluffLine(id: BluffFormId, v: EntryValues, test: AnyItemTest): string {
	const seat = seatName(v.seat ?? v[id], test);
	const answer = String(v.answer ?? '');
	switch (id) {
		case 'allAnswer':
		case 'stops':
		case 'goesOn':
			return t(`bluff-tests.step.${id}`);
		case 'answers':
			return t('bluff-tests.step.answers', { seat, answer });
		case 'picks':
			return t('bluff-tests.step.picks', { seat });
		case 'nextTurn':
			return t('bluff-tests.step.nextTurn', { seat: seatName(v.honest, test) });
		case 'ends':
			return t('bluff-tests.check.ends', { outcome: roundName('bluff', 'option', v.outcome) });
		case 'hasPoints':
			return t('bluff-tests.check.hasPoints', { seat, count: Number(v.count) });
		case 'seatWins':
			return t('bluff-tests.check.seatWins', { seats: seat });
		case 'guessesNow':
			return t('bluff-tests.check.guessesNow', { seat });
		case 'isNow':
			return t('bluff-tests.check.isNow', { phase: roundName('bluff', 'option', v.phase) });
		case 'seesReal':
		case 'hasAnswered':
			return t(`bluff-tests.check.${id}`, { seat, answer });
		case 'usualTurns':
			return t('bluff-tests.check.usualTurns', {
				players: String(v.players),
				count: Number(v.count)
			});
		case 'canPlay':
			return t(v.can ? 'bluff-tests.check.canPlay' : 'bluff-tests.check.cannotPlay', {
				count: String(v.players)
			});
		case 'probe':
			return probeLine(v, test);
	}
}

/** What a failed check got, in words, where it has more to say than its value. */
export function roundGot(
	kind: RoundKind,
	id: string,
	got: unknown,
	test: AnyItemTest,
	table: TestTable
): string | undefined {
	switch (id) {
		case 'ends':
		case 'isNow':
			return typeof got === 'string' ? roundName(kind, 'option', got) : undefined;
		case 'sideWins':
		case 'isOnSide':
			return typeof got === 'string' ? teamName(got, table) : undefined;
		case 'seesRole':
			return table.ruleset.types.find((role) => role.id === got)?.one;
		case 'isNamed':
		case 'answersNow':
		case 'asksNow':
		case 'guessesNow':
		case 'leadsRoom1':
		case 'leadsRoom2':
			return typeof got === 'number' ? seatName(got, test) : undefined;
		case 'seatWins':
		case 'mayName':
		case 'mayAsk':
		case 'mayAccuse':
		case 'leads':
			return Array.isArray(got) ? listed(got.map((seat) => seatName(seat, test))) : undefined;
	}
}
