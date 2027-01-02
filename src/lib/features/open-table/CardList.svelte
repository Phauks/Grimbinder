<script lang="ts">
	import { groupedCards } from '#lib/core/open-table/card-list.ts';
	import type { ReadGroup } from '#lib/core/open-table/readable.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import CardButton from './CardButton.svelte';
	import type { TableLink } from './table-link.svelte.ts';

	/** Every different card of this game, by the deck it came in; never where one is now. */
	interface Props {
		table: TableLink;
		onread: (id: string, among: ReadGroup[]) => void;
	}
	let { table, onread }: Props = $props();
	let find = $state('');

	// Asked for on coming here, and again for another table.
	$effect(() => table.readCards());
	const groups = $derived(
		groupedCards(table.cards ?? [], find).map(({ deck, cards }) => ({
			name: deck ?? t('open-table.otherCards'),
			cards
		}))
	);
	const none = $derived.by(() => {
		if (table.cardsState === 'none') return t('open-table.cardsNone');
		if (table.cardsState === 'hidden') return t('open-table.cardsHidden');
		return table.cards ? t('none.cards') : t('open-table.cardsLoading');
	});
</script>

<div class="list" data-testid="open-table-cards">
	<SearchField
		label={t('open-table.cardsSearch')}
		placeholder={t('open-table.cardsSearch')}
		bind:value={find}
	/>
	{#each groups as { name, cards }, at (at)}
		<section>
			<h3>{name} <CountBadge count={cards.length} /></h3>
			<div class="cards">
				{#each cards as card (card.id)}
					<CardButton {card} onclick={() => onread(card.id, groups)} />
				{/each}
			</div>
		</section>
	{:else}<NoneState icon="deck" text={none} fill />{/each}
</div>

<style>
	.list {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-height: 100%;
	}
	section {
		display: grid;
		gap: var(--space-3);
	}
	h3 {
		margin: 0;
		font-size: 1rem;
		overflow-wrap: anywhere;
	}
	.cards {
		container-type: inline-size;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		align-items: center;
		gap: var(--space-2);
	}
	.cards > :global(*) {
		--piece-width: calc((100cqw - 3 * var(--space-2)) / 4);
	}
</style>
