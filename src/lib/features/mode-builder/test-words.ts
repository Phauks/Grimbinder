/**
 * The words the lines of every kind of game's tests share (`test-lines.ts`): its seats, teams
 * and counts by name, and any question of its engine as a sentence.
 */
import type { EntryValues } from '#lib/core/item-tests/entry-forms.ts';
import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
import { SEAT_NAMES } from '#lib/core/item-tests/table.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import type { TestTable } from './test-table.ts';

/** An alignment's name in the game, or its id. */
export function teamName(id: unknown, table: TestTable | undefined): string {
	return table?.ruleset.alignments.find((a) => a.id === id)?.name ?? String(id);
}

/** A seat by its place in the cast (0 is the first) or the character first cast there. */
export function seatName(ref: unknown, test: AnyItemTest): string {
	const index =
		typeof ref === 'number' ? ref : typeof ref === 'string' ? (test.cast ?? []).indexOf(ref) : -1;
	return SEAT_NAMES[index] ?? String(ref);
}

/** A free-form value with each "@seat" as that seat's name. */
export function valueText(value: unknown, test: AnyItemTest): string {
	if (value === undefined) return '';
	return JSON.stringify(value, (_key, v: unknown) =>
		typeof v === 'string' && v.startsWith('@')
			? seatName(/^@\d+$/.test(v) ? Number(v.slice(1)) : v.slice(1), test)
			: v
	);
}

/** "2 Werewolves", in the game's words. */
export function countOf(type: unknown, count: unknown, table: TestTable | undefined): string {
	const word = table?.ruleset.types.find((rule) => rule.id === type);
	const name = (count === 1 ? word?.one : word?.many) ?? String(type);
	return t('modes.tests.check.dealt', { count: String(count), type: name });
}

export function probeLine(v: EntryValues, test: AnyItemTest): string {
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
