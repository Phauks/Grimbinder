<script lang="ts">
	import type { BackgroundScene } from '#lib/core/backgrounds/background-file.ts';
	import { layersFallback } from '#lib/core/backgrounds/layers.ts';
	import type { MovingId } from '#lib/core/backgrounds/moving.ts';
	import { stillCss } from '#lib/core/backgrounds/still.ts';
	import fire from '#lib/assets/backgrounds/thumb-fire.jpg';
	import rain from '#lib/assets/backgrounds/thumb-rain.jpg';
	import stars from '#lib/assets/backgrounds/thumb-stars.jpg';
	import vortex from '#lib/assets/backgrounds/thumb-vortex.jpg';
	import yinyang from '#lib/assets/backgrounds/thumb-yinyang.jpg';
	import { layerThumb } from './moving/layer-thumbs.svelte.ts';

	/**
	 * A small still picture of a background, filling its box: the background tiles and the
	 * Workshop's cards. One made of layers shows its own two colours until its picture is drawn
	 * by the list's one `LayerThumbs`, and on a device that can't draw it.
	 */
	let { scene }: { scene: BackgroundScene } = $props();

	/** Still pictures of each moving background at its first preset, drawn by its own scene. */
	const THUMBS: Record<MovingId, string> = { vortex, fire, rain, stars, yinyang };

	const thumb = $derived(scene.kind === 'layers' ? layerThumb(scene.layers) : undefined);
</script>

{#if scene.kind === 'moving'}
	<img class="swatch" src={THUMBS[scene.id]} alt="" draggable="false" />
{:else if scene.kind === 'layers'}
	<span
		class="swatch drawn"
		style:background-image={thumb
			? `url(${thumb})`
			: `linear-gradient(${layersFallback(scene.layers).join(', ')})`}
	></span>
{:else}
	<span class="swatch" style:background={stillCss(scene)}></span>
{/if}

<style>
	.swatch {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: inherit;
		box-shadow: inherit;
		object-fit: cover;
	}
	.drawn {
		background-position: center;
		background-size: cover;
	}
</style>
