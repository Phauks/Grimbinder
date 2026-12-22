import type { PlayerName } from '#lib/core/data/index.ts';
import { DEFAULT_GAME } from '#lib/core/data/game-characters.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { typeWord } from '#lib/core/data/ruleset/ports.ts';
import type { ItemTest } from '#lib/core/item-tests/format.ts';
import {
	formOf,
	type EntryFormId,
	type EntryValues,
	type RawEntry
} from '#lib/core/item-tests/entry-forms.ts';
import { SEAT_NAMES } from '#lib/core/item-tests/table.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { TestTable } from './test-table.ts';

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

/** An alignment's name in the game, or its id. */
export function teamName(id: unknown, table: TestTable | undefined): string {
	return table?.ruleset.alignments.find((a) => a.id === id)?.name ?? String(id);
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

/** Whether the test plays Clocktower, whose own steps and causes other games leave out. */
export const isClocktower = (table: TestTable | undefined) => table?.ruleset.id === DEFAULT_GAME;

/** The test's players: each seat's name, character id and the character when the game has it. */
export function playersOf(test: ItemTest, table: TestTable | undefined) {
	return (test.cast ?? []).map((id, i) => ({
		name: (SEAT_NAMES[i] ?? String(i + 1)) as PlayerName,
		id,
		character: table?.characters.get(id)
	}));
}

/** A seat by its place in the cast (0 is the first) or the character first cast there. */
function seatName(ref: unknown, test: ItemTest): string {
	const index =
		typeof ref === 'number' ? ref : typeof ref === 'string' ? (test.cast ?? []).indexOf(ref) : -1;
	return SEAT_NAMES[index] ?? String(ref);
}

/** A free-form value with each "@seat" as that seat's name. */
function valueText(value: unknown, test: ItemTest): string {
	if (value === undefined) return '';
	return JSON.stringify(value, (_key, v: unknown) =>
		typeof v === 'string' && v.startsWith('@')
			? seatName(/^@\d+$/.test(v) ? Number(v.slice(1)) : v.slice(1), test)
			: v
	);
}

/** One step or check of a test, as the tests file writes it, in words. */
export function entryLine(raw: RawEntry, test: ItemTest, table: TestTable | undefined): string {
	const form = formOf(raw);
	return form ? formLine(form.id, form.values, test, table) : valueText(raw, test);
}

function formLine(
	id: EntryFormId,
	v: EntryValues,
	test: ItemTest,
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

/** "2 Werewolves", in the game's words. */
function countOf(type: unknown, count: unknown, table: TestTable | undefined): string {
	const word = table ? typeWord(table.ruleset, String(type)) : undefined;
	const name = (count === 1 ? word?.one : word?.many) ?? String(type);
	return t('modes.tests.check.dealt', { count: String(count), type: name });
}

function probeLine(v: EntryValues, test: ItemTest): string {
	const args = Object.fromEntries(
		Object.entries(v).flatMap(([key, value]) =>
			key.startsWith('arg.') ? [[key.slice(4), value]] : []
		)
	);
	const probe = String(v.probe);
	const line = t(`modes.tests.expect.${v.expect as 'is'}`, {
		probe: Object.keys(args).length ? `${probe} ${valueText(args, test)}` : probe,
		value: valueText(v.value, test)
	});
	return v.at === undefined ? line : t('modes.tests.at', { check: line, path: String(v.at) });
}

/** What a failed check got, in the words of its own line where it has a form of its own. */
export function gotText(
	raw: RawEntry,
	got: unknown,
	test: ItemTest,
	table: TestTable | undefined
): string {
	if (got === null) return t('common.none');
	const form = formOf(raw);
	const line = (values: EntryValues, id = form!.id) =>
		formLine(id, { ...form!.values, ...values }, test, table);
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
		case 'wins':
		case 'goesOn': {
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
