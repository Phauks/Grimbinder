<script lang="ts">
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { myItems } from './workshop-publish.svelte.ts';

	/**
	 * The Workshop items that go with a deleted account, each with who takes it over instead when
	 * it has collaborators (Trevor, 2026-12-18: "Delete them, offer hand-over first").
	 */
	interface Props {
		items: readonly WorkshopItem[];
		/** Who takes each item over, by item id; one left out is taken down. */
		chosen: Record<string, string>;
	}
	let { items, chosen = $bindable() }: Props = $props();

	function choose(id: string, name: string) {
		const others = Object.entries(chosen).filter(([item]) => item !== id);
		chosen = Object.fromEntries(name ? [...others, [id, name]] : others);
	}
</script>

<ul data-testid="delete-workshop-items">
	{#each items as item (item.id)}
		{@const people = myItems.collaborators(item.id)}
		<li>
			{item.name}
			{#if people.length}
				<Select
					label={t('workshop.people.handOverTo', { name: item.name })}
					value={chosen[item.id] ?? ''}
					options={[
						{ value: '', label: t('workshop.people.takeDown') },
						...people.map((name) => ({ value: name, label: name }))
					]}
					onChange={(name) => choose(item.id, name)}
				/>
			{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		gap: var(--space-2);
		margin: 0 0 var(--space-3);
	}
</style>
