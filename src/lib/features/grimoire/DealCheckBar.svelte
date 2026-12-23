<!--
	The check of the deal on the board (Trevor, 2026-12-22: "On the board"), over the bank's
	strip: two seats tapped swap, or everything is dealt again. The bank's own button is Show
	characters while this shows; the ✕ leaves without showing anyone (`dealCheck`).
-->
<script lang="ts">
	import { dealAgain, swapDealt, type DealtTile } from '#lib/core/rules/setup/bag-plan.ts';
	import ShowCharactersDialog from '#lib/features/room/ShowCharactersDialog.svelte';
	import { dealCheck } from '#lib/features/setup/deal-check.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import BankAsk from './BankAsk.svelte';
	import type { Grimoire } from './grimoire.svelte.ts';

	let { grimoire }: { grimoire: Grimoire } = $props();

	const game = $derived(grimoire.game);
	const pair = $derived(dealCheck.picked);

	function move(moves: DealtTile[]) {
		if (moves.length && grimoire.run({ type: 'MoveDealtTiles', moves })) dealCheck.picked = [];
	}
</script>

<BankAsk label={t('setup.dealCheck')} testid="deal-check" onCancel={() => dealCheck.stop()}>
	<span class="act"
		><Button
			variant="quiet"
			icon="swap"
			disabled={pair.length < 2}
			onclick={() => move(swapDealt(game, pair[0], pair[1]))}>{t('setup.dealCheck.swap')}</Button
		></span
	>
	<span class="act"
		><Button
			variant="quiet"
			icon="random"
			disabled={dealCheck.seats(game).length < 2}
			onclick={() => move(dealAgain(game, Math.random, dealCheck.seats(game)))}
			>{t('setup.dealCheck.again')}</Button
		></span
	>
	<IconButton icon="close" label={t('setup.dealCheck.done')} onclick={() => dealCheck.stop()} />
</BankAsk>

<ShowCharactersDialog
	bind:open={dealCheck.asking}
	{game}
	characters={grimoire.open.characters}
	onShow={() => dealCheck.stop()}
/>

<style>
	.act {
		display: grid;
		flex: 1 1 auto;
		min-width: 0;
		max-width: calc(12 * var(--u));
	}
	.act:first-child {
		margin-inline-start: auto;
	}
	.act + :global(.icon-button) {
		flex: none;
		margin-inline-start: auto;
	}
	/* On a phone's strip the words alone, so Done keeps its own room beside them. */
	@container bank-ask (width < 24rem) {
		.act :global(.icon) {
			display: none;
		}
		.act :global(.button) {
			padding-inline: var(--space-2);
		}
	}
</style>
