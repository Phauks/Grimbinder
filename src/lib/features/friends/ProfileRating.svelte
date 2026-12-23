<script lang="ts">
	import type { StorytellerRating } from '#lib/core/feedback/index.ts';
	import AccoladeBadge from '#lib/features/room/AccoladeBadge.svelte';
	import RatingStars from '#lib/features/room/RatingStars.svelte';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import PageSection from '#lib/ui/layout/PageSection.svelte';

	/**
	 * How players rate this person as a Storyteller, on their profile page, while they show it
	 * (Trevor, 2026-12-23, option A): the average, how many it is from, and accolades given.
	 */
	let { rating }: { rating: StorytellerRating } = $props();
</script>

<PageSection title={t('room.feedback.asHost')}>
	<div class="rating" data-testid="profile-rating">
		<p>
			<strong>{t('room.feedback.ratingValue', { rating: intl.number(rating.rating) })}</strong>
			<RatingStars rating={rating.rating} />
			<span class="muted"
				>{t('room.feedback.fromPlayersOver', {
					players: rating.players,
					games: rating.games
				})}</span
			>
		</p>
		{#if rating.accolades.length}
			<ul>
				{#each rating.accolades as { id, count } (id)}
					<li><AccoladeBadge {id} {count} /></li>
				{/each}
			</ul>
		{/if}
	</div>
</PageSection>

<style>
	.rating {
		display: grid;
		gap: var(--space-3);
	}
	p {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		margin: 0;
	}
	strong {
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.8rem;
		line-height: 1.1;
	}
	.muted {
		color: var(--on-surface-muted);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
