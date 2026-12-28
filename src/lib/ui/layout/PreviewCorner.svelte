<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The buttons that set a preview moving (Play, Lightning), in its lower corner. They lie over
	 * the preview, so nothing around it moves. Its parent is positioned.
	 */
	let { children }: { children: Snippet } = $props();
</script>

<div class="corner">{@render children()}</div>

<style>
	.corner {
		position: absolute;
		z-index: var(--z-above-2);
		inset-block-end: var(--space-2);
		inset-inline-end: var(--space-2);
		display: flex;
		gap: var(--space-2);
	}
	/* Over any background or board. */
	.corner :global(.icon-button) {
		background: var(--surface-raised);
	}
</style>
