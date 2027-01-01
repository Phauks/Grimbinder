<script lang="ts">
	import { layersAt, type Layer } from '#lib/core/backgrounds/layers.ts';
	import { keepLayerThumb, layerThumb } from './layer-thumbs.svelte.ts';
	import MovingBackdrop from './MovingBackdrop.svelte';

	/**
	 * Draws the small pictures that stand for layered backgrounds in a list (`layerThumb`), one
	 * after another on one canvas nobody sees, so a long list never holds a canvas each: a
	 * browser only keeps a few alive (https://www.khronos.org/webgl/wiki/HandlingContextLost).
	 */
	let { all }: { all: readonly (readonly Layer[])[] } = $props();

	/** How long one is kept drawing, for the pictures in it to load. */
	const SETTLE = 300;

	const next = $derived(all.find((layers) => !layerThumb(layers)));
	/** The last picture taken, with the layers it shows. */
	let shot: { layers: readonly Layer[]; url: string } | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function took(layers: readonly Layer[], url: string) {
		shot = { layers, url };
		timer ??= setTimeout(() => {
			timer = undefined;
			if (shot) keepLayerThumb(shot.layers, shot.url);
		}, SETTLE);
	}
	$effect(() => () => clearTimeout(timer));
</script>

{#if next}
	<div class="stage" aria-hidden="true">
		<MovingBackdrop
			layers={layersAt(next, false)}
			contained
			held
			onshot={(url) => took(next, url)}
		/>
	</div>
{/if}

<style>
	.stage {
		position: absolute;
		top: 0;
		left: 0;
		width: calc(8 * var(--u));
		aspect-ratio: 3 / 2;
		opacity: 0;
		pointer-events: none;
	}
</style>
