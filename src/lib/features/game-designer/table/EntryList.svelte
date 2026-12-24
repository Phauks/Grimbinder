<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import BuilderField from '../BuilderField.svelte';
	import type { Designer } from '../designer.svelte.ts';
	import EntryHead from '../EntryHead.svelte';
	import { fieldAt } from './table-fields.ts';

	/**
	 * A list in the file of a game the app runs (its teams, roles or cards): each entry under a band
	 * with its name, then its settings from the format guide, and a new one added by name, which
	 * its id comes from. Sits on a `BuilderTable`.
	 */
	interface Entry {
		id: string;
		label: string;
		/** Something is still on it, so it can't go. */
		locked?: boolean;
	}
	interface Props {
		designer: Designer;
		/** Where the list is in the file (`game.types`). */
		path: string;
		entries: readonly Entry[];
		/** The settings shown, in order. */
		fields: readonly string[];
		/** What a setting may be, where it names something else in the file. */
		choices?: Readonly<Record<string, readonly { value: string; label: string }[]>>;
		onRemove: (id: string) => void;
		/** "New role", and what adds one of that name; left out where the list can't grow. */
		add?: {
			label: string;
			run: (name: string) => void;
			/** Why none can be added now, in the field's place for the name. */
			stopped?: string;
		};
		/** Settings with controls of their own, after an entry's others. */
		more?: Snippet<[id: string, at: number]>;
	}
	let { designer, path, entries, fields, choices = {}, onRemove, add, more }: Props = $props();

	const guide = $derived(designer.tableKind?.guide ?? []);
	const keys = $derived(path.split('.'));
	const parent = $derived(keys.at(-1) ?? '');
	const values = $derived(
		keys.reduce<unknown>((at, key) => (at as Record<string, unknown>)?.[key], designer.file)
	);
	const valueAt = (i: number, field: string) =>
		(values as Record<string, unknown>[] | undefined)?.[i]?.[field];

	let name = $state('');
	function addNamed() {
		if (!add || add.stopped || !name.trim()) return;
		add.run(name.trim());
		name = '';
	}
</script>

{#each entries as entry, i (entry.id)}
	{@const at = `${path}[${i}]`}
	<EntryHead
		path={at}
		name={entry.label}
		removeLabel={t('table-designer.remove', { name: entry.label })}
		locked={entry.locked}
		onRemove={() => onRemove(entry.id)}
	/>
	{#each fields as field (field)}
		<BuilderField
			field={fieldAt(guide, path, field)}
			{parent}
			path="{at}.{field}"
			value={valueAt(i, field)}
			choices={choices[field]}
			onChange={(v) => designer.set([...keys, i, field], v)}
			onGuide={() => designer.guideTo(`${path}.${field}`)}
		/>
	{/each}
	{@render more?.(entry.id, i)}
{/each}
{#if add}
	<div class="add">
		<TextField
			label={add.label}
			bind:value={name}
			placeholder={add.stopped}
			disabled={!!add.stopped}
			oncommit={addNamed}
		/>
		<Button
			icon="add"
			disabled={!!add.stopped || !name.trim()}
			aria-label={t('table-designer.addTo', { list: add.label })}
			onclick={addNamed}
		>
			{t('table-designer.add')}
		</Button>
	</div>
{/if}

<style>
	.add {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: minmax(0, 24rem) auto;
		justify-content: start;
		align-items: end;
		gap: var(--space-2);
	}
</style>
