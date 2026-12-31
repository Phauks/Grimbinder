<script lang="ts">
	import ItemCover from './ItemCover.svelte';
	import type { CoverItem } from './item-covers.svelte.ts';

	/** The item in use, first in its page's gallery; its logo has its own place on that page. */
	let { item }: { item: CoverItem } = $props();
</script>

<div class="slide" data-testid="workshop-close-up">
	<ItemCover item={{ ...item, logo: undefined }} live />
</div>

<style>
	.slide {
		box-sizing: border-box;
		width: 100%;
		aspect-ratio: 16 / 9;
		max-height: 60dvh;
		border: var(--card-border);
		border-radius: var(--radius-md);
		overflow: hidden;
	}
</style>
