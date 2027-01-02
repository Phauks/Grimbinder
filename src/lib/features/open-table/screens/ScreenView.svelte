<script lang="ts">
	import type { ScreenPart } from '#lib/core/open-table/screens.ts';
	import ScreenPartView from './ScreenPartView.svelte';

	/**
	 * A game's own screen, or a piece of a large one: our own parts in the places and colours its
	 * maker gave them, never their markup, and nothing of it shows outside its edges.
	 */
	interface Props {
		/** In the screen's own pixels: how big what shows of it is, and where that begins. */
		width: number;
		height: number;
		x?: number;
		y?: number;
		/** The whole screen, which its parts are placed in; what shows of it with none. */
		whole?: { width: number; height: number };
		parts: readonly ScreenPart[];
		/** One of its pixels, as a CSS length. */
		pixel: string;
		onpress?: (part: number, value: string | undefined) => void;
		offline?: boolean;
		lone?: { part: number; press: string };
	}
	let {
		width,
		height,
		x = 0,
		y = 0,
		whole = { width, height },
		parts,
		pixel,
		onpress,
		offline,
		lone
	}: Props = $props();
</script>

<span
	class="screen"
	style:--p={pixel}
	style:width="calc({width} * var(--p))"
	style:height="calc({height} * var(--p))"
>
	<span
		class="whole"
		style:left="calc({-x} * var(--p))"
		style:top="calc({-y} * var(--p))"
		style:width="calc({whole.width} * var(--p))"
		style:height="calc({whole.height} * var(--p))"
	>
		{#each parts as part (part.id)}<ScreenPartView {part} {onpress} {offline} {lone} />{/each}
	</span>
</span>

<style>
	.screen {
		position: relative;
		display: block;
		overflow: hidden;
		contain: strict;
		pointer-events: none;
	}
	.whole {
		position: absolute;
		display: block;
	}
</style>
