<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import BuilderTable from '../BuilderTable.svelte';

	/**
	 * One kind of thing a game holds, on the Game designer (M136; Trevor picked A, 2026-12-22:
	 * "show the game, add in a dialog"): how many it has and the buttons that add more in the
	 * card's header, then what it holds.
	 */
	interface Props {
		title: string;
		count: number;
		/** Where it is in the file, for jumping to it from the output. */
		path: string;
		testid: string;
		/** What the game holds none of. */
		none: { icon: IconSlot; text: string };
		buttons: Snippet;
		children: Snippet;
	}
	let { title, count, path, testid, none, buttons, children }: Props = $props();
</script>

<BuilderTable {path} {testid}>
	{#snippet head()}
		<div class="head">
			<h3>{title} <CountBadge {count} /></h3>
			<div class="buttons">{@render buttons()}</div>
		</div>
	{/snippet}
	<div class="body">
		{#if count > 0}{@render children()}{:else}<NoneState {...none} />{/if}
	</div>
</BuilderTable>

<style>
	.head,
	.buttons,
	h3 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.head {
		flex-wrap: wrap;
		justify-content: space-between;
	}
	h3 {
		margin: 0;
		font-size: inherit;
		font-family: inherit;
	}
	/* The whole card, not one of its columns of settings. */
	.body {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		min-width: 0;
	}
	.body :global(h4) {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: var(--space-1) 0 0;
		font-size: 1rem;
		color: var(--on-surface-muted);
	}
	.body :global(ul) {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
