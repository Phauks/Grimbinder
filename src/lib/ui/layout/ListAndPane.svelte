<script lang="ts">
	import type { Snippet } from 'svelte';
	import { watchRootFont } from '#lib/ui/root-font.svelte.ts';

	/**
	 * A list beside what is open from it where there is room for both, one at a time where not
	 * (Trevor picked it for Messages, 2026-12-22), in a page that is `full`: both reach the
	 * screen's edges with a line between them. What is open brings its own way back to the list.
	 */
	interface Props {
		/** Whether both fit, for what is open to leave out its way back. */
		wide: boolean;
		/** Something is open: where only one fits, it shows in place of the list. */
		open: boolean;
		testid: string;
		list: Snippet;
		children: Snippet;
	}
	let { wide = $bindable(), open, testid, list, children }: Props = $props();

	/** The width, in rem, from which the two fit side by side. */
	const WIDE_REM = 44;
	const font = watchRootFont();
	let width = $state(0);
	$effect.pre(() => {
		wide = width >= WIDE_REM * font.current;
	});
</script>

<!-- Measured outside .both, whose columns depend on the answer. -->
<div class="room" bind:clientWidth={width}>
	<div class="both" class:wide data-testid={testid}>
		{#if wide || !open}<div class="list">{@render list()}</div>{/if}
		{@render children()}
	</div>
</div>

<style>
	.room {
		block-size: 100%;
		min-block-size: 0;
	}
	.both {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		block-size: 100%;
		min-block-size: 0;
	}
	.both.wide {
		grid-template-columns: minmax(16rem, 22rem) minmax(0, 1fr);
		overflow: hidden;
	}
	.list {
		display: grid;
		min-block-size: 0;
	}
	.wide .list {
		border-inline-end: 1px solid var(--border);
	}
</style>
