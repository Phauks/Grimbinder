<script lang="ts">
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
	import { kindIcon } from '#lib/features/workshop/workshop-text.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import MessagesPanel from './MessagesPanel.svelte';

	/** Picks an item on the Workshop to send in a chat. Everyone can open those it lists. */
	interface Props {
		open?: boolean;
		wide: boolean;
		onpick: (item: WorkshopItem) => void;
	}
	let { open = $bindable(false), wide, onpick }: Props = $props();

	/** Rows shown at once; a search finds the rest. */
	const SHOWN = 50;
	let query = $state('');
	$effect(() => {
		if (!open) return;
		query = '';
		void workshopList.load();
	});
	const found = $derived.by(() => {
		const typed = query.trim().toLowerCase();
		return workshopList.items
			.filter((item) => `${item.name} ${item.author}`.toLowerCase().includes(typed))
			.slice(0, SHOWN);
	});
</script>

<MessagesPanel bind:open {wide} title={t('messages.card.pickWorkshop')}>
	<SearchField
		label={t('messages.card.findWorkshop')}
		placeholder={t('messages.card.findWorkshop')}
		bind:value={query}
	/>
	<ul {@attach moreGlow} data-testid="pick-workshop">
		{#each found as item (item.id)}
			<ItemRow
				icon={kindIcon(item.kind)}
				name={item.name}
				line={t('workshop.given.line', {
					kind: t(`workshop.kinds.${item.kind}`),
					author: item.author
				})}
				onclick={() => {
					open = false;
					onpick(item);
				}}
			/>
		{:else}
			{#if workshopList.status === 'ready'}
				<NoneState as="li" icon="search" text={t('none.matches')} />
			{:else}
				<li class="muted">{workshopList.error || t('friends.loading')}</li>
			{/if}
		{/each}
	</ul>
</MessagesPanel>

<style>
	/* One height however many match, so the sheet stays put. */
	ul {
		block-size: 50dvh;
		overflow: auto;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.muted {
		color: var(--on-surface-muted);
	}
</style>
