import {
	entryForm,
	probeFields,
	type EntryField,
	type EntryValues
} from '#lib/core/item-tests/entry-forms.ts';
import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import { cardsOf } from '#lib/core/elections/rules.ts';
import type { TestTable } from './test-table.ts';

/** A form's fields as its answers stand: `Any question` asks for its probe's arguments too. */
export function fieldsOf(
	id: string,
	values: EntryValues,
	{ forms }: TestTable
): readonly EntryField[] {
	return id === 'probe' ? probeFields(values.probe, forms) : entryForm(id, forms).fields;
}

const firstCard = (game: ElectionParts | undefined) => game && cardsOf(game)[0]?.id;

/** What a field starts with: the first choice where there is one, else nothing. */
function startOf(field: EntryField, i: number, test: AnyItemTest, table: TestTable): unknown {
	if (field.optional) return undefined;
	const seats = test.cast?.length ?? 0;
	switch (field.kind) {
		case 'seat':
			// A second player asked for is another one.
			return seats ? Math.min(i, seats - 1) : undefined;
		case 'seats':
		case 'characters':
			return [];
		case 'card':
			return firstCard(table.election);
		case 'cards':
			return [firstCard(table.election)].filter((card) => card !== undefined);
		case 'cardCounts':
			return {};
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
	id: string,
	last: { values: EntryValues; fields: readonly EntryField[] },
	test: AnyItemTest,
	table: TestTable
): EntryValues {
	const kept = (values: EntryValues, field: EntryField, i: number) =>
		last.values[field.key] !== undefined &&
		last.fields.some((f) => f.key === field.key && f.kind === field.kind)
			? last.values[field.key]
			: (values[field.key] ?? startOf(field, i, test, table));
	const first: EntryValues = {};
	entryForm(id, table.forms).fields.forEach(
		(field, i) => (first[field.key] = kept(first, field, i))
	);
	fieldsOf(id, first, table).forEach((field, i) => (first[field.key] = kept(first, field, i)));
	return first;
}

/** Whether every question that needs an answer has one. */
export function isAnswered(fields: readonly EntryField[], values: EntryValues): boolean {
	return fields.every((f) => f.optional || (values[f.key] !== undefined && values[f.key] !== ''));
}
