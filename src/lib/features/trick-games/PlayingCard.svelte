<script lang="ts">
	import { suitOf, type TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CardShape from '#lib/ui/cards/CardShape.svelte';
	import { cardInk, cardName, cardRank, suitIcon } from './trick-words.ts';

	/**
	 * A card of a trick-taking game, as wide as the box it is in: its rank and suit in the
	 * corner, which still reads when the next card lies over the rest, and the suit large. Left
	 * with no card, its back.
	 */
	interface Props {
		rules: Pick<TrickRules, 'deck'>;
		card?: string;
		/** A power makes it count as 0. */
		zero?: boolean;
	}

	let { rules, card, zero = false }: Props = $props();
	const name = $derived(card ? cardName(rules, card) : t('trick-games.faceDown'));
</script>

<CardShape
	label={zero ? t('trick-games.asZero', { card: name }) : name}
	back={!card}
	id={card}
	ink={card && cardInk(rules, card)}
>
	{#if card}
		{@const icon = suitIcon(rules, suitOf(card))}
		<span class="corner"><b>{cardRank(rules, card)}</b><span>{icon}</span></span>
		<span class="pip">{icon}</span>
		{#if zero}<span class="zero">0</span>{/if}
	{/if}
</CardShape>

<style>
	.corner {
		position: absolute;
		top: 4cqi;
		left: 5cqi;
		display: grid;
		justify-items: center;
		min-width: 30cqi;
		line-height: 1;
	}
	b {
		font-family: var(--font-heading);
		font-size: 34cqi;
		font-weight: 700;
		line-height: 1.05;
	}
	.corner span {
		font-size: 25cqi;
	}
	.pip {
		position: absolute;
		right: 9cqi;
		bottom: 9cqi;
		font-size: 47cqi;
		line-height: 1;
	}
	.zero {
		position: absolute;
		top: 4cqi;
		right: 5cqi;
		display: grid;
		place-items: center;
		width: 32cqi;
		height: 32cqi;
		border-radius: var(--radius-full);
		background: var(--ink);
		color: var(--card);
		font-size: 24cqi;
		font-weight: 700;
	}
</style>
