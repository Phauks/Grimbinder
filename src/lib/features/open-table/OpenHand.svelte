<script lang="ts">
	import type { OwnPiece } from '#lib/core/open-table/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CardButton from './CardButton.svelte';

	/** Someone's hand at a table where hands are open: each card is pressed to read it up close. */
	interface Props {
		name: string;
		pieces: readonly OwnPiece[];
		/** The name is the sheet's title already. */
		titled?: boolean;
		onread: (id: string) => void;
	}
	let { name, pieces, titled = false, onread }: Props = $props();
</script>

<div class="hand" data-testid="open-hand">
	{#if !titled}<h2>{t('open-table.handOf', { name })}</h2>{/if}
	<div class="cards">
		{#each pieces as card (card.id)}<CardButton {card} onclick={() => onread(card.id)} />{/each}
	</div>
</div>

<style>
	.hand {
		display: grid;
		gap: var(--space-3);
	}
	h2 {
		margin: 0;
		font-size: var(--section-title-size);
	}
	.cards {
		--piece-width: 5.5rem;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
</style>
