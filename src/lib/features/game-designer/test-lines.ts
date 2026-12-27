import type { PlayerName } from '#lib/core/data/index.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import type { TypeRole } from '#lib/core/data/ruleset/parts/types.ts';
import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
import {
	formOf,
	type BoardFormId,
	type EntryValues,
	type RawEntry
} from '#lib/core/item-tests/entry-forms.ts';
import { SEAT_NAMES } from '#lib/core/item-tests/table.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { ElectionFormId } from '#lib/core/item-tests/election-forms.ts';
import type { NightFormId } from '#lib/core/item-tests/night-forms.ts';
import type { WordFormId } from '#lib/core/item-tests/word-forms.ts';
import { electionLine } from './elections/election-lines.ts';
import { nightGot, nightLine } from './one-night/night-lines.ts';
import { roundGot, roundLine } from './rounds/round-lines.ts';
import { wordGot, wordLine } from './word-games/word-lines.ts';
import type { TestTable } from './test-table.ts';
import { countOf, probeLine, seatName, teamName, valueText } from './test-words.ts';

/**
 * A game's test (`core/item-tests/format.ts`) in words for the Game designer's Tests piece:
 * its players by name and character, each step as what happens, each check as what must be
 * so. Seats are the test's players, Ana, Ben, Cat, ... in seating order.
 */

/** A character's name, or its id when the game doesn't know it. */
function characterName(id: unknown, table: TestTable | undefined): string {
	if (typeof id !== 'string') return String(id);
	// eslint-disable-next-line grim/names-as-badges -- a step reads as one sentence; the test's Players list shows each character as its badge
	return table?.characters.get(id)?.name ?? id;
}

/** A game's name: one the app plays, the one the test plays, or its id. */
function gameName(id: unknown, table: TestTable | undefined): string {
	if (table && table.ruleset.id === id) return table.ruleset.name;
	return rulesetById(String(id))?.name ?? String(id);
}

/** A death's cause in the game's words. */
export function causeName(cause: unknown, table: TestTable | undefined): string {
	switch (cause) {
		case 'execution':
		case 'exile':
		case 'other':
			return t(`modes.tests.cause.${cause}`);
		case 'demon': {
			return (
				table?.ruleset.types.find((type) => type.nightKill)?.one ?? t('modes.tests.cause.demon')
			);
		}
		default:
			return characterName(cause, table);
	}
}

/** Whether the test's game has a type with this place in it, such as rule characters. */
export const hasRole = (table: TestTable | undefined, role: TypeRole): boolean =>
	!!table?.ruleset.types.some((type) => (type as { role?: TypeRole }).role === role);

/** The test's players: each seat's name, character id and the character when the game has it. */
export function playersOf(test: AnyItemTest, table: TestTable | undefined) {
	return (test.cast ?? []).map((id, i) => ({
		name: (SEAT_NAMES[i] ?? String(i + 1)) as PlayerName,
		id,
		character: table?.characters.get(id)
	}));
}

/** One step or check of a test, as the tests file writes it, in words. */
export function entryLine(raw: RawEntry, test: AnyItemTest, table: TestTable | undefined): string {
	const form = formOf(raw, table?.forms);
	return form ? lineOf(form.id, form.values, test, table) : valueText(raw, test);
}

function lineOf(id: string, v: EntryValues, test: AnyItemTest, table: TestTable | undefined) {
	if (table?.election) return electionLine(id as ElectionFormId, v, test, table, table.election);
	if (table?.night) return nightLine(id as NightFormId, v, test, table, table.night);
	if (table?.word) return wordLine(id as WordFormId, v, test, table);
	if (table?.round) return roundLine(table.round, id, v, test, table);
	return boardLine(id as BoardFormId, v, test, table);
}

function boardLine(
	id: BoardFormId,
	v: EntryValues,
	test: AnyItemTest,
	table: TestTable | undefined
): string {
	const seat = seatName(v.seat, test);
	const character = characterName(v.character, table);
	const label = String(v.label);
	switch (id) {
		case 'dies':
			return v.cause === undefined
				? t('modes.tests.step.dies', { seat })
				: t('modes.tests.step.diesBy', { seat, cause: causeName(v.cause, table) });
		case 'drunk':
		case 'poisoned':
		case 'execute':
		case 'nomineeChose':
			return t(`modes.tests.step.${id}`, { seat });
		case 'reminder':
		case 'moves':
			return t(`modes.tests.step.${id}`, { seat, character, label });
		case 'becomes':
			return v.alignment === undefined
				? t('modes.tests.step.becomes', { seat, character })
				: t('modes.tests.step.becomesTeam', {
						seat,
						character,
						team: teamName(v.alignment, table)
					});
		case 'rule':
			return t('modes.tests.step.rule', { character });
		case 'nominate':
			return t('modes.tests.step.nominate', {
				seat: seatName(v.by, test),
				other: seatName(v.nominee, test)
			});
		case 'votes': {
			const seats = Array.isArray(v.seats) ? v.seats.map((s) => seatName(s, test)) : [];
			return t('modes.tests.step.votes', { seats: seats.join(', ') || t('common.none') });
		}
		case 'dusk':
		case 'newDay':
			return t(`modes.tests.step.${id}`);
		case 'do':
			return t('modes.tests.step.do', { command: valueText(v.command, test) });
		case 'alive':
			return t(v.state === 'dead' ? 'modes.tests.check.dead' : 'modes.tests.check.alive', { seat });
		case 'wins':
			return t('modes.tests.check.wins', { team: teamName(v.team, table) });
		case 'goesOn':
			return t('modes.tests.check.goesOn');
		case 'votesNeeded':
			return t('modes.tests.check.votesNeeded', { votes: String(v.votes) });
		case 'mayNominate':
			return t(v.may === 'yes' ? 'modes.tests.check.may' : 'modes.tests.check.mayNot', { seat });
		case 'wakes': {
			const night = v.night === 'first' ? 'First' : 'Other';
			return t(`modes.tests.check.${v.wakes === 'yes' ? 'wakes' : 'sleeps'}${night}`, {
				character
			});
		}
		case 'isCharacter':
			return t('modes.tests.check.isCharacter', { seat, character });
		case 'deals':
			return t('modes.tests.check.deals', {
				players: String(v.players),
				dealt: countOf(v.type, v.count, table)
			});
		case 'game':
			return t('modes.tests.check.game', { game: gameName(v.game, table) });
		case 'probe':
			return probeLine(v, test);
	}
}

/** What a failed check got, in the words of its own line where it has a form of its own. */
export function gotText(
	raw: RawEntry,
	got: unknown,
	test: AnyItemTest,
	table: TestTable | undefined
): string {
	if (got === null) return t('common.none');
	const form = formOf(raw, table?.forms);
	const line = (values: EntryValues, id = form!.id) =>
		lineOf(id, { ...form!.values, ...values }, test, table);
	const night = form && table?.night && nightGot(form.id, got, test, table, table.night);
	if (night) return night;
	const word = form && table?.word && wordGot(form.id, got, test, table);
	if (word) return word;
	const round = form && table?.round && roundGot(table.round, form.id, got, test, table);
	if (round) return round;
	switch (form?.id) {
		case 'alive':
			if (typeof got === 'boolean') return line({ state: got ? 'dead' : 'alive' });
			break;
		case 'mayNominate':
			if (typeof got === 'boolean') return line({ may: got ? 'yes' : 'no' });
			break;
		case 'isCharacter':
			return line({ character: got });
		case 'game':
			return line({ game: got });
		case 'onTrack':
		case 'failed':
			return line({ count: got });
		case 'leads':
			return line({ seat: got });
		case 'wins':
		case 'goesOn': {
			if (table?.election) {
				const { winner } = got as { winner?: { team: string } };
				return winner ? line({ team: winner.team }, 'wins') : line({}, 'goesOn');
			}
			if (!Array.isArray(got)) break;
			const teams = (got as { winner?: unknown }[]).map((end) =>
				line({ team: end.winner }, 'wins')
			);
			return teams.length ? [...new Set(teams)].join(', ') : line({}, 'goesOn');
		}
		case 'deals':
			if (typeof got !== 'object' || got === null) break;
			return Object.entries(got)
				.map(([type, count]) => countOf(type, count, table))
				.join(', ');
		case 'wakes':
			if (Array.isArray(got)) return got.map((id) => characterName(id, table)).join(', ');
	}
	return valueText(got, test);
}
