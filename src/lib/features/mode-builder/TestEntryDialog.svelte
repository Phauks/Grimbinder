<script lang="ts">
	import { untrack } from 'svelte';
	import {
		entryForm,
		formOf,
		type BoardFormId,
		type EntryValues
	} from '#lib/core/item-tests/entry-forms.ts';
	import { rawTests, withEntry, withTest } from '#lib/core/item-tests/edit-tests.ts';
	import type { RawEntry } from '#lib/core/item-tests/entry-forms.ts';
	import type { AnyItemTest } from '#lib/core/item-tests/format.ts';
	import type { ElectionFormId } from '#lib/core/item-tests/election-forms.ts';
	import type { NightFormId } from '#lib/core/item-tests/night-forms.ts';
	import { roundName } from './rounds/round-lines.ts';
	import type { WordFormId } from '#lib/core/item-tests/word-forms.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import type { Designer } from './designer.svelte.ts';
	import { modeDraft } from './draft.svelte.ts';
	import { isClocktower } from './test-lines.ts';
	import type { TestTable } from './test-table.ts';
	import TestField from './TestField.svelte';
	import { fieldsOf, isAnswered, valuesFor } from './test-values.ts';

	/**
	 * Add a step or Add a check, and the same form again for one already in the test (M100;
	 * Trevor picked A, 2026-12-18): what happens or what must be so, then what that asks for.
	 * Confirm waits until the tests file would read with it. Made anew for each opening.
	 */
	interface Props {
		open: boolean;
		designer: Designer;
		test: AnyItemTest;
		table: TestTable;
		kind: 'step' | 'check';
		/** The entry's place in the test; none to add one. */
		at?: number;
	}

	let { open = $bindable(), designer, test, table, kind, at }: Props = $props();

	/** Steps only Clocktower has: its characters' own reminders and its rule characters. */
	const CLOCKTOWER_STEPS: readonly string[] = ['drunk', 'poisoned', 'rule', 'nomineeChose'];

	const raw = $derived(rawTests(designer.testsJson)[designer.openAt]);
	const entries = $derived(kind === 'step' ? table.forms.steps : table.forms.checks);
	const start = untrack(() => {
		const entry = at === undefined ? undefined : (raw?.steps as RawEntry[] | undefined)?.[at];
		const read = entry && formOf(entry, table.forms);
		if (read) return read;
		// The most common one the test can have as it is.
		const [id] = Object.entries(entries).find(([, form]) => test.cast || !form.cast)!;
		return { id, values: valuesFor(id, { values: {}, fields: [] }, test, table) };
	});
	let id = $state(start.id);
	let values = $state.raw<EntryValues>(start.values);

	const forms = $derived(
		Object.keys(entries).filter(
			(f) =>
				f === start.id ||
				((test.cast || !entries[f]!.cast) && (isClocktower(table) || !CLOCKTOWER_STEPS.includes(f)))
		)
	);
	const fields = $derived(fieldsOf(id, values, table));
	const next = $derived(
		raw && isAnswered(fields, values)
			? withTest(
					designer.testsJson,
					designer.openAt,
					withEntry(raw, at, entryForm(id, table.forms).write(values))
				)
			: undefined
	);
	const without = $derived(
		raw && at !== undefined
			? withTest(designer.testsJson, designer.openAt, withEntry(raw, at, undefined))
			: undefined
	);
	const ready = $derived(next !== undefined && designer.testsRead(next));

	function choose(form: string) {
		values = valuesFor(form, { values, fields }, test, table);
		id = form;
	}

	function change(key: string, value: unknown) {
		const changed = { ...values, [key]: value };
		// Another question has its own arguments; another character its own reminders.
		if (key === 'probe') values = valuesFor(id, { values: changed, fields }, test, table);
		else if (key === 'character' && 'label' in values) values = { ...changed, label: undefined };
		else values = changed;
	}

	function keep(file: unknown) {
		modeDraft.setTests(file);
		open = false;
	}

	/** A form's name; every one of a kit's has its own (`labels.test.ts`). */
	function formName(form: string): string {
		if (table.election) return t(`election-designer.form.${form as ElectionFormId}`);
		if (table.night) return t(`night-designer.form.${form as NightFormId}`);
		if (table.word) return t(`word-designer.form.${form as WordFormId}`);
		if (table.round) return roundName(table.round, 'form', form);
		return t(`modes.tests.form.${form as BoardFormId}`);
	}

	const title = $derived(
		kind === 'step'
			? t(at === undefined ? 'modes.tests.addStep' : 'modes.tests.editStep')
			: t(at === undefined ? 'modes.tests.addCheck' : 'modes.tests.editCheck')
	);
</script>

<Dialog bind:open {title}>
	<div class="form" data-testid="test-entry">
		<Select
			label={t(kind === 'step' ? 'modes.tests.what' : 'modes.tests.check')}
			value={id}
			options={forms.map((f) => ({ value: f, label: formName(f) }))}
			onChange={choose}
			testid="test-entry-form"
		/>
		{#each fields as field (field.key)}
			<TestField {field} {values} {test} {table} onChange={(v) => change(field.key, v)} />
		{/each}
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => keep(next)}
			disabled={!ready}
			start={at === undefined ? undefined : remove}
		/>
	{/snippet}
</Dialog>

{#snippet remove()}
	<DeleteButton
		label={t(kind === 'step' ? 'modes.tests.removeStep' : 'modes.tests.removeCheck')}
		disabled={!designer.testsRead(without)}
		onclick={() => keep(without)}
	/>
{/snippet}

<style>
	/* Room for the usual two or three questions, so choosing another form seldom moves Confirm. */
	.form {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		min-height: 17rem;
	}
</style>
