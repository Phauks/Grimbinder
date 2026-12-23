<script lang="ts">
	import { MAX_RATING } from '#lib/core/feedback/index.ts';

	/**
	 * A rating drawn as five stars, filled as far as it goes. Only a picture: the number is
	 * written beside it ("4.5 of 5").
	 */
	let { rating }: { rating: number } = $props();
</script>

<span
	class="stars"
	aria-hidden="true"
	data-stars={'★'.repeat(MAX_RATING)}
	style:--fill="{(rating / MAX_RATING) * 100}%"
></span>

<style>
	.stars {
		display: inline-block;
		font-size: 1.1em;
		line-height: 1;
		white-space: nowrap;
		background-image: linear-gradient(90deg, var(--accent) var(--fill), var(--border) var(--fill));
		background-clip: text;
		color: transparent;
	}
	.stars::before {
		content: attr(data-stars);
	}
</style>
