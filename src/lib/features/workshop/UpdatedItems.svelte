<script lang="ts">
	// The Workshop items updating as the app starts, on the update screen (Trevor, 2026-12-27).
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { StartItem } from '#lib/features/about/start-items.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import { kindIcon } from './workshop-text.ts';

	let { items }: { items: readonly StartItem[] } = $props();

	const line = (item: StartItem) => {
		const versions = t('workshop.updates.line', {
			have: versionLabel(item.have),
			newest: versionLabel(item.newest)
		});
		return item.notes ? `${versions} · ${item.notes}` : versions;
	};
</script>

<ul data-testid="updated-items">
	{#each items as item (item.id)}
		<ItemRow icon={kindIcon(item.kind)} name={item.name} line={line(item)} wrap>
			{#snippet state()}
				{#if item.state === 'failed'}{t('workshop.updates.notUpdated')}{/if}
			{/snippet}
		</ItemRow>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
</style>
