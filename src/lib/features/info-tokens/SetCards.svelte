<!--
	An info token set's cards, under the sections they are listed in (Trevor, 2026-12-16:
	Questions, Actions, Info), as a Workshop item's page and the Library show them. Tapping a card
	shows it as players see it.
-->
<script lang="ts">
	import type { SetCard } from '#lib/core/data/info-token-sets.ts';
	import { INFO_TOKEN_GROUPS } from '#lib/core/data/info-tokens.ts';
	import { plainText } from '#lib/core/text/rich.ts';
	import ShowToPlayer from '#lib/features/show/ShowToPlayer.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import InfoTokenTile from './InfoTokenTile.svelte';

	let { cards }: { cards: readonly SetCard[] } = $props();

	const sections = $derived(
		INFO_TOKEN_GROUPS.map((group) => ({
			group,
			cards: cards
				.filter((card) => card.group === group)
				.sort((a, b) =>
					plainText(a.text).localeCompare(plainText(b.text), undefined, { sensitivity: 'base' })
				)
		})).filter((section) => section.cards.length > 0)
	);

	let showing = $state(false);
	let shown = $state('');
</script>

<div class="sections" data-testid="set-cards">
	{#each sections as section (section.group)}
		<h3 class="group">{t(`info-tokens.group.${section.group}`)}</h3>
		<ul class="cards">
			{#each section.cards as card (card.id)}
				<InfoTokenTile
					text={card.text}
					asks={card.asks}
					onchoose={() => {
						shown = card.text;
						showing = true;
					}}
				/>
			{/each}
		</ul>
	{/each}
</div>

<ShowToPlayer bind:open={showing} title={shown} />

<style>
	.sections {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.group {
		margin: 0;
		font-size: 1rem;
		color: var(--on-surface-muted);
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(10 * var(--u))), 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
