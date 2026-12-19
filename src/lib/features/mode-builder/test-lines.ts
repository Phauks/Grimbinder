import type { PlayerName } from '#lib/core/data/index.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { isCheck, type Check, type ItemTest, type Step } from '#lib/core/item-tests/format.ts';
import { SEAT_NAMES } from '#lib/core/item-tests/table.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * A game's test (`core/item-tests/format.ts`) in words for the Game designer's Tests piece:
 * its players by name and character, each step as what happens, each check as what must be
 * so. Seats are the test's players, Ana, Ben, Cat, ... in seating order.
 */

/** A character's name, or its id when the game doesn't know it. */
function nameOf(id: unknown, characters: CharacterLookup | undefined): string {
	if (typeof id !== 'string') return String(id);
	// eslint-disable-next-line grim/names-as-badges -- a step reads as one sentence; the test's Players list shows each character as its badge
	return characters?.get(id)?.name ?? id;
}

/** The test's players: each seat's name, character id and the character when the game has it. */
export function playersOf(test: ItemTest, characters: CharacterLookup | undefined) {
	return (test.cast ?? []).map((id, i) => ({
		name: (SEAT_NAMES[i] ?? String(i + 1)) as PlayerName,
		id,
		character: characters?.get(id)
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

function stepLine(step: Step, test: ItemTest, characters: CharacterLookup | undefined): string {
	const seat = (ref: unknown) => seatName(ref, test);
	const name = (id: unknown) => nameOf(id, characters);
	const v = step.value;
	const list = Array.isArray(v) ? (v as unknown[]) : [];
	switch (step.step) {
		case 'dies':
			return Array.isArray(v)
				? t('modes.tests.step.diesBy', { seat: seat(list[0]), cause: name(list[1]) })
				: t('modes.tests.step.dies', { seat: seat(v) });
		case 'drunk':
		case 'poisoned':
		case 'execute':
		case 'nomineeChose':
			return t(`modes.tests.step.${step.step}`, { seat: seat(v) });
		case 'reminder':
			return t('modes.tests.step.reminder', {
				seat: seat(list[0]),
				character: name(list[1]),
				label: String(list[2])
			});
		case 'becomes':
			return t('modes.tests.step.becomes', { seat: seat(list[0]), character: name(list[1]) });
		case 'moves':
			return t('modes.tests.step.moves', {
				character: name(list[0]),
				label: String(list[1]),
				seat: seat(list[2])
			});
		case 'rule':
			return t('modes.tests.step.rule', { character: name(v) });
		case 'nominate':
			return t('modes.tests.step.nominate', { seat: seat(list[0]), other: seat(list[1]) });
		case 'votes':
			return t('modes.tests.step.votes', {
				seats: list.length ? list.map(seat).join(', ') : t('common.none')
			});
		case 'dusk':
		case 'newDay':
			return t(`modes.tests.step.${step.step}`);
		case 'do':
			return t('modes.tests.step.do', { command: valueText(v, test) });
	}
}

function checkLine(check: Check, test: ItemTest): string {
	const args = Object.keys(check.args).length ? valueText(check.args, test) : '';
	const probe = args ? `${check.probe} ${args}` : check.probe;
	const key = check.not ? (`${check.expect}Not` as const) : check.expect;
	const line = t(`modes.tests.expect.${key}`, { probe, value: valueText(check.value, test) });
	return check.at === undefined ? line : t('modes.tests.at', { check: line, path: check.at });
}

/** One step or check of a test, in words. */
export function entryLine(
	entry: Step | Check,
	test: ItemTest,
	characters: CharacterLookup | undefined
): string {
	return isCheck(entry) ? checkLine(entry, test) : stepLine(entry, test, characters);
}

/** A check's answer for its Got line, with each "@seat" as that seat's name. */
export function gotText(value: unknown, test: ItemTest): string {
	return valueText(value, test);
}
