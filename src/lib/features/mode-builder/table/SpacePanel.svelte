<script lang="ts">
	import type { Snippet } from 'svelte';

	/** The settings of what is picked on the board above it: a space, a quest, a role's turn. */
	interface Props {
		title: string;
		children: Snippet;
	}
	let { title, children }: Props = $props();
</script>

<div class="space" data-testid="designer-space">
	<b>{title}</b>
	{@render children()}
</div>

<style>
	.space {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-3);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
</style>
