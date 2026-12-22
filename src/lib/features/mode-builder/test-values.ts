import {
	entryForm,
	probeFields,
	type EntryField,
	type EntryFormId,
	type EntryValues
} from '#lib/core/item-tests/entry-forms.ts';
import type { ItemTest } from '#lib/core/item-tests/format.ts';
import type { TestTable } from './test-table.ts';

/** A form's fields as its answers stand: `Any question` asks for its probe's arguments too. */
export function fieldsOf(id: EntryFormId, values: EntryValues): readonly EntryField[] {
	return id === 'probe' ? probeFields(values.probe) : entryForm(id).fields;
}

/** What a field starts with: the first choice where there is one, else nothing. */
function startOf(field: EntryField, i: number, test: ItemTest, table: TestTable): unknown {
	if (field.optional) return undefined;
	const seats = test.cast?.length ?? 0;
	switch (field.kind) {
		case 'seat':
			// A second player asked for is another one.
			return seats ? Math.min(i, seats - 1) : undefined;
		case 'seats':
		case 'characters':
			return [];
		case 'choice':
			return field.of?.[0];
		case 'team':
			return table.ruleset.alignments[0]?.id;
		case 'type':
			return table.ruleset.types[0]?.id;
		case 'game':
			return table.ruleset.id;
		case 'players':
			return seats || 7;
		case 'number':
			return 1;
		case 'boolean':
			return true;
		default:
			return undefined;
	}
}

/** A form's answers, keeping what the last ones gave to the same questions. */
export function valuesFor(
	id: EntryFormId,
	last: { values: EntryValues; fields: readonly EntryField[] },
	test: ItemTest,
	table: TestTable
): EntryValues {
	const kept = (values: EntryValues, field: EntryField, i: number) =>
		last.values[field.key] !== undefined &&
		last.fields.some((f) => f.key === field.key && f.kind === field.kind)
			? last.values[field.key]
			: (values[field.key] ?? startOf(field, i, test, table));
	const first: EntryValues = {};
	entryForm(id).fields.forEach((field, i) => (first[field.key] = kept(first, field, i)));
	fieldsOf(id, first).forEach((field, i) => (first[field.key] = kept(first, field, i)));
	return first;
}

/** Whether every question that needs an answer has one. */
export function isAnswered(fields: readonly EntryField[], values: EntryValues): boolean {
	return fields.every((f) => f.optional || (values[f.key] !== undefined && values[f.key] !== ''));
}
