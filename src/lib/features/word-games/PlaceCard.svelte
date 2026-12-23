<script lang="ts">
	import type { PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
	import { outsideRole } from '#lib/core/word-games/place-rules.ts';
	import type { PlaceCard } from '#lib/core/word-games/place.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** What a card says in a game of places: the place and a role there, or that they don't know it. */
	interface Props {
		rules: PlaceParts;
		card: PlaceCard;
	}

	let { rules, card }: Props = $props();
</script>

{#if card.odd}
	<span class="kind">{t('word-games.youAre')}</span>
	<strong>{outsideRole(rules).one}</strong>
	<span class="kind">{t('word-games.findPlace')}</span>
{:else}
	<span class="kind">{t('word-games.place')}</span>
	<strong>{card.place}</strong>
	{#if card.role}<span class="kind">{t('word-games.yourRole', { role: card.role })}</span>{/if}
{/if}
