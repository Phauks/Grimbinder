<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * One setting on a Game designer card: its name, and its control under it, or beside it when
	 * it is a switch. Nothing of the file's own writing is on it (Trevor, 2026-12-24: hard to
	 * understand); the File guide is under Advanced. A `wide` one (a list, a block of text) takes
	 * the card's whole width.
	 */
	interface Props {
		label: string;
		/** Where it is in the file, as a problem names it (`setup.pool.count`). */
		path?: string;
		/** The label's id, for a control labelled by it. */
		labelId?: string;
		children: Snippet;
		/** `data-field`. */
		field?: string;
		/** Takes the card's whole width. */
		wide?: boolean;
		/** A small control (a switch) on the name's line. */
		inline?: boolean;
	}

	let { label, path, labelId, children, field, wide = false, inline = false }: Props = $props();
</script>

<div class="row" class:wide data-path={path} data-field={field}>
	<div class="top">
		<span class="label" id={labelId}>{label}</span>
		{#if inline}<span class="inline">{@render children()}</span>{/if}
	</div>
	{#if !inline}<div class="control">{@render children()}</div>{/if}
</div>

<style>
	.row {
		display: grid;
		align-content: start;
		gap: var(--space-1);
		min-width: 0;
	}
	.row.wide {
		grid-column: 1 / -1;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1);
		min-width: 0;
		/* As tall as a switch's, so the controls side by side line up. */
		min-height: var(--tap-target);
	}
	.inline {
		margin-inline-start: auto;
	}
	.label {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.control {
		min-width: 0;
	}
</style>
