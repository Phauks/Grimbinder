import {
	entryForm,
	probeFields,
	type EntryField,
	type EntryValues
} from '#lib/core/item-tests/entry-forms.ts';
import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
import { MASTER } from '#lib/core/word-games/clues.ts';
import type { TestTable } from './test-table.ts';

/** A form's fields as its answers stand: `Any question` asks for its probe's arguments too. */
export function fieldsOf(
	id: string,
	values: EntryValues,
	{ forms }: TestTable
): readonly EntryField[] {
	return id === 'probe' ? probeFields(values.probe, forms) : entryForm(id, forms).fields;
}

/** The player who writes the word has no vote, and gets none. */
const votes = (seat: number, test: AnyItemTest) => test.cast?.[seat] !== MASTER;

/** What a field starts with: the first choice where there is one, else nothing. */
function startOf(field: EntryField, i: number, test: AnyItemTest, table: TestTable): unknown {
	if (field.optional) return undefined;
	const seats = test.cast?.length ?? 0;
	const card = table.cards?.[0]?.value;
	switch (field.kind) {
		case 'seat':
			// A second player asked for is another one.
			return seats ? Math.min(i, seats - 1) : undefined;
		case 'seats':
		case 'characters':
			return [];
		case 'card':
			return card;
		case 'cards': {
			const centre = table.night?.night.cards?.centre;
			// A game of elections' deck: one card to start from.
			if (!table.night || !centre) return card === undefined ? [] : [card];
			// A one night game's centre holds the same number every time: the cards the players
			// were not dealt, as many as the game has of each.
			const left = table.night.types.flatMap(({ id, most = 1 }) =>
				Array.from({ length: most }, () => id)
			);
			for (const id of test.cast ?? []) if (left.includes(id)) left.splice(left.indexOf(id), 1);
			return left.slice(0, centre);
		}
		case 'rolls':
			return Array.from({ length: seats }, () =>
				table.night?.night.dice?.two?.includes(seats) ? [1, 1] : 1
			);
		case 'pointsAt':
			// Everyone at the next player round.
			return Array.from({ length: seats }, (_, seat) => {
				const others = Array.from({ length: seats }, (_, i) => (seat + 1 + i) % seats);
				return votes(seat, test) ? others.find((at) => votes(at, test)) : null;
			});
		case 'yesNoAt':
			return Array.from({ length: seats }, (_, seat) => (votes(seat, test) ? true : null));
		case 'choices':
			return field.of?.slice(0, 1) ?? [];
		case 'points':
			return Array.from({ length: seats }, () => 0);
		case 'texts':
			return [''];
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
