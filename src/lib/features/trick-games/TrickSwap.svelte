<script lang="ts">
	import type { TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import PlayingCard from './PlayingCard.svelte';
	import { cardRank } from './trick-words.ts';

	/** Whoever took a trick chooses the card in it to have for one of theirs. */
	interface Props {
		rules: TrickRules;
		/** The card they give for it; closed without one. */
		card: string | undefined;
		wanted: readonly string[];
		onswap: (card: string, wanted: string) => void;
		onclose: () => void;
	}

	let { rules, card: given, wanted, onswap, onclose }: Props = $props();
</script>

<Dialog
	bind:open={() => !!given, (open) => !open && onclose()}
	title={t('trick-games.swapWhich', { rank: given ? cardRank(rules, given) : '' })}
>
	<div class="wanted">
		{#each wanted as card (card)}
			<button
				type="button"
				data-testid="trick-wanted-{card}"
				onclick={() => given && onswap(given, card)}><PlayingCard {rules} {card} /></button
			>
		{/each}
	</div>
</Dialog>

<style>
	.wanted {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
	}
	button {
		width: 5rem;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
</style>
