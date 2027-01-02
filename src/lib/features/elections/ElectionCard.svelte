<script lang="ts">
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import PictureCard from '#lib/ui/cards/PictureCard.svelte';
	import { cardPicture } from './election-pictures.ts';
	import { cardName, sideOfCard } from './election-words.ts';

	/** A policy or quest card, in a hand or on its track, as wide as the box it is in. */
	let { rules, card }: { rules: ElectionRules; card: string } = $props();
</script>

<PictureCard
	name={cardName(rules, card)}
	picture={cardPicture(rules, card)}
	tone={sideOfCard(rules, card)}
/>
