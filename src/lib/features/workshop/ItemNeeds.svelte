<script lang="ts">
	import { resolve } from '$app/paths';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { priceText } from './sales/sales-text.ts';
	import { libraryVersion } from './workshop-library.svelte.ts';
	import { kindIcon } from './workshop-text.ts';

	/** What a Workshop item needs, downloaded with it unless switched off. */
	interface Props {
		needs: readonly WorkshopItem[];
		withNeeds: boolean;
		/** The ids of those the reader has to buy first, which don't download with it. */
		toBuy?: readonly string[];
	}
	let { needs, withNeeds = $bindable(), toBuy = [] }: Props = $props();

	const there = (need: WorkshopItem) => libraryVersion(need.id) !== undefined;
</script>

<PageSection title={t('workshop.needs')} count={needs.length}>
	{#if needs.length === 0}
		<NoneState />
	{:else}
		<ul class="rows" data-testid="workshop-needs">
			{#each needs as need (need.id)}
				<ItemRow
					icon={kindIcon(need.kind)}
					name={need.name}
					line="{t(`workshop.kind.${need.kind}`)} · {need.author}"
					href={resolve('/workshop/[id]', { id: need.id })}
					have={there(need)}
				>
					{#snippet state()}
						{#if there(need)}
							<Icon name="check" />
							{t('workshop.inLibrary')}
						{:else if toBuy.includes(need.id)}
							<Icon name="buy" />
							{t('sales.needs.buy', { price: priceText(need.price) })}
						{:else if withNeeds}
							<Icon name="download" />
							{t('workshop.needsWith')}
						{:else}
							{t('workshop.needsSkipped')}
						{/if}
					{/snippet}
				</ItemRow>
			{/each}
		</ul>
		<Toggle
			label={t('workshop.needsAll')}
			checked={withNeeds}
			disabled={needs.every((need) => there(need) || toBuy.includes(need.id))}
			onChange={(on) => (withNeeds = on)}
		/>
	{/if}
</PageSection>

<style>
	.rows {
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;
		display: grid;
	}
</style>
