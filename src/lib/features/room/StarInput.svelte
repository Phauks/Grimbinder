<script lang="ts">
	import { MAX_RATING } from '#lib/core/feedback/index.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';

	/**
	 * Five stars to rate with, in halves (the Game over sheet): tapping a star rates it, and
	 * tapping the same star again takes off half.
	 */
	interface Props {
		legend: string;
		rating: number | undefined;
		/** A star's accessible name. */
		star: (number: number) => string;
		/** A line under the stars. */
		hint?: string;
		testid: string;
	}

	let { legend, rating = $bindable(), star: name, hint, testid }: Props = $props();

	const stars = Array.from({ length: MAX_RATING }, (_, i) => i + 1);
	/** How much of a star is filled: 1, 0.5 or 0. */
	const fill = (star: number) => Math.max(0, Math.min(1, (rating ?? 0) - star + 1));
</script>

<fieldset>
	<legend>{legend}</legend>
	<div class="stars">
		{#each stars as star (star)}
			<button
				type="button"
				class="star"
				style:--fill="{fill(star) * 100}%"
				aria-label={name(star)}
				aria-pressed={fill(star) > 0}
				onclick={() => (rating = rating === star ? star - 0.5 : star)}>★</button
			>
		{/each}
		<!-- Always there, so a first rating moves nothing. -->
		<span class="value" data-testid={testid}
			>{rating === undefined
				? ''
				: t('room.feedback.ratingValue', { rating: intl.number(rating) })}</span
		>
	</div>
	{#if hint}<p>{hint}</p>{/if}
</fieldset>

<style>
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: var(--space-1);
	}
	p {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.85rem;
	}
	.stars {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	.star {
		min-width: var(--tap-target);
		min-height: var(--tap-target);
		padding: 0;
		border: 0;
		background: none;
		font-size: 2rem;
		line-height: 1;
		touch-action: manipulation;
		/* A half star is the star's left half in the accent colour. */
		background-image: linear-gradient(90deg, var(--accent) var(--fill), var(--border) var(--fill));
		background-clip: text;
		color: transparent;
		cursor: pointer;
	}
	.value {
		min-width: 4em;
		margin-inline-start: var(--space-2);
		font-variant-numeric: tabular-nums;
	}
</style>
