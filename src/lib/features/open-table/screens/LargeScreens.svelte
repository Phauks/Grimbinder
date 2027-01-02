<script lang="ts">
	import type { ShownScreen } from '#lib/core/open-table/screen-blocks.ts';
	import type { ShownPiece } from '#lib/core/open-table/pieces.ts';
	import { pressId } from '#lib/core/open-table/screens.ts';
	import LargeScreen from './LargeScreen.svelte';

	/**
	 * A game's own screens to be used, each as large as it fits: one that lies on the table, or what
	 * it puts over the whole view, which is in the panel instead so nothing covers the table.
	 */
	interface Props {
		blocks: readonly ShownScreen[];
		/** The piece they lie on. */
		piece?: ShownPiece;
		/** These have been looked at. */
		onseen?: () => void;
		onpress: (id: string, value: string | undefined) => void;
		offline: boolean;
	}
	let { blocks, piece, onseen, onpress, offline }: Props = $props();
	$effect(() => {
		if (blocks.length) onseen?.();
	});
</script>

<div class="blocks">
	{#each blocks as { screen, block } (`${screen.id}:${block?.id}`)}
		<LargeScreen
			{screen}
			{block}
			{piece}
			{offline}
			onpress={(part, value) => onpress(pressId(screen.id, part), value)}
		/>
	{/each}
</div>

<style>
	.blocks {
		display: grid;
		gap: var(--space-4);
	}
</style>
