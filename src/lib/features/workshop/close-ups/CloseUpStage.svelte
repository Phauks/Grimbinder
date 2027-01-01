<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The room a close-up is drawn in: one size whatever card it is on, so the app's own pieces
	 * look as they do in a game, then made as large as the card allows. What is `behind` fills the
	 * whole card, which may be wider.
	 */
	interface Props {
		/** Given how many px a 430th of its width is, for pieces sized in px. */
		children: Snippet<[unit: number]>;
		behind?: Snippet;
		/**
		 * Fills a wider card's width too, cutting off what is above and below, but never this much
		 * of the height, from its middle: 0 to 1.
		 */
		inView?: number;
	}
	let { children, behind, inView = 1 }: Props = $props();

	let boxWidth = $state(0);
	let boxHeight = $state(0);
	let width = $state(0);
	let height = $state(0);
	const scale = $derived(
		width && height ? Math.min(boxWidth / width, boxHeight / (height * inView)) : 0
	);
</script>

<div class="box" bind:clientWidth={boxWidth} bind:clientHeight={boxHeight}>
	{@render behind?.()}
	<div
		class="stage"
		bind:clientWidth={width}
		bind:clientHeight={height}
		style:transform="translate(-50%, -50%) scale({scale})"
	>
		{#if width}{@render children(width / 430)}{/if}
	</div>
</div>

<style>
	.box {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	.stage {
		position: absolute;
		top: 50%;
		left: 50%;
		box-sizing: border-box;
		width: 27rem;
		height: 15.2rem;
	}
</style>
