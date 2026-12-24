<script lang="ts">
	import type { HostRating } from '#lib/core/sync/public-games.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * A Storyteller's public rating beside their name (Trevor, 2026-12-23, option A): one star,
	 * the average, and how many players it is from.
	 */
	let { rating, bare = false }: { rating: HostRating; bare?: boolean } = $props();

	const value = $derived(intl.number(rating.rating));
	const from = $derived(t('room.feedback.fromPlayers', { count: rating.players }));
	const said = $derived(
		`${t('room.feedback.hostRating')}: ${t('room.feedback.ratingValue', { rating: value })} ${from}`
	);
</script>

<span class="rating" data-testid="host-rating">
	<span class="visually-hidden">{said}</span>
	<span aria-hidden="true"
		><span class="star">★</span>
		<strong>{value}</strong>{#if !bare}{` ${from}`}{/if}</span
	>
</span>

<style>
	.rating {
		white-space: nowrap;
		color: var(--on-surface-muted);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
	}
	strong {
		color: var(--on-surface);
	}
	.star {
		color: var(--accent);
	}
</style>
