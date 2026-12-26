<script lang="ts">
	import type { BackgroundScene } from '#lib/core/backgrounds/background-file.ts';
	import { layersFallback } from '#lib/core/backgrounds/layers.ts';
	import { layerThumb } from './moving/layer-thumbs.svelte.ts';

	/**
	 * A small still picture of a background, filling its box: the background tiles and the
	 * Workshop's cards. It shows its own two colours until its picture is drawn by the list's one
	 * `LayerThumbs`, and on a device that can't draw it.
	 */
	let { scene }: { scene: BackgroundScene } = $props();

	const thumb = $derived(layerThumb(scene.layers));
</script>

<span
	class="swatch"
	style:background-image={thumb
		? `url(${thumb})`
		: `linear-gradient(${layersFallback(scene.layers).join(', ')})`}
></span>

<style>
	.swatch {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: inherit;
		box-shadow: inherit;
		background-position: center;
		background-size: cover;
	}
</style>
