<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * One labelled row of a seat's sheet on the player's Grim, with a line under it (Trevor: rows
	 * with dividers), so a guess never reads as a note.
	 */
	interface Props {
		label: string;
		testid: string;
		children: Snippet;
	}

	let { label, testid, children }: Props = $props();
</script>

<div class="row" data-testid={testid}>
	<span class="label">{label}</span>
	{@render children()}
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: calc(6 * var(--u)) 1fr;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-1) 0;
		border-bottom: 1px solid var(--border);
	}
	.label {
		font-family: var(--font-control);
		font-weight: 600;
	}
</style>
