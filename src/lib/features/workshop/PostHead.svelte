<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The line over a review or an issue's post: who wrote it and what about, which wraps, then
	 * its buttons, which stay at the end of the first line.
	 */
	interface Props {
		children: Snippet;
		tools: Snippet;
	}
	let { children, tools }: Props = $props();
</script>

<div class="head">
	<div class="who">{@render children()}</div>
	<div class="tools">{@render tools()}</div>
</div>

<style>
	.head {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: start;
		column-gap: var(--space-2);
	}
	.who {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: var(--space-3);
		min-height: var(--tap-target);
	}
	.tools {
		display: flex;
	}
</style>
