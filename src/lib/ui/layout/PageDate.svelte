<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The date a page's words are from, at its end: nothing goes under a page's name (Trevor,
	 * 2026-12-27).
	 */
	let { children }: { children: Snippet } = $props();
</script>

<p>{@render children()}</p>

<style>
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
