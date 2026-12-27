<script lang="ts">
	// The Workshop items updating as the app starts, on the update screen (Trevor, 2026-12-27).
	import { onMount } from 'svelte';
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import { startItems, type StartItem } from '#lib/features/about/start-items.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import { kindIcon } from './workshop-text.ts';

	/** `app`: the app's own changes follow, under their heading. */
	let { items, app }: { items: readonly StartItem[]; app: boolean } = $props();

	// Seen here, so no popup tells of them again.
	onMount(() => void (startItems.seen = true));

	const line = (item: StartItem) => {
		const versions = t('workshop.updates.line', {
			have: versionLabel(item.have),
			newest: versionLabel(item.newest)
		});
		return item.notes ? `${versions} · ${item.notes}` : versions;
	};
</script>

<h3>{t('shell.navSectionWorkshop')}</h3>
<ul data-testid="updated-items">
	{#each items as item (item.id)}
		<ItemRow icon={kindIcon(item.kind)} name={item.name} line={line(item)} wrap>
			{#snippet state()}
				{#if item.state === 'failed'}{t('workshop.updates.notUpdated')}{/if}
			{/snippet}
		</ItemRow>
	{/each}
</ul>
{#if app}<h3>{t('workshop.updates.app')}</h3>{/if}

<style>
	h3 {
		margin: 0;
		padding-block: var(--space-2) var(--space-1);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		letter-spacing: 0.04em;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
</style>
