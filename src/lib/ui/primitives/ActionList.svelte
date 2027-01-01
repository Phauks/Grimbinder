<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A run of ActionRows under its heading, such as Session's Game and Room. */
	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<section class="action-list">
	<h3>{title}</h3>
	{@render children()}
</section>

<style>
	:global(.action-list) + .action-list {
		margin-block-start: var(--space-4);
	}
	h3 {
		margin: 0;
		padding-block: var(--space-1);
		border-bottom: 1px solid var(--heading);
		color: var(--heading);
		font-size: var(--section-title-size);
		font-weight: 600;
	}
</style>
