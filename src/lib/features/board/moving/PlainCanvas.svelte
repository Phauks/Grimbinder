<script lang="ts">
	// A background of still colours, glows and pictures (`layersPlain`), drawn when it opens and
	// when its size or a setting changes, without three.js.
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import { drawPlainLayers } from './plain-layers.ts';

	let { layers, onshot }: { layers: readonly Layer[]; onshot?: (url: string) => void } = $props();

	/** Sharper than this can't be told apart, and costs a phone memory. */
	const SHARPEST = 2;

	let canvas = $state.raw<HTMLCanvasElement>();
	let width = $state(0);
	let height = $state(0);
	/** Undefined until they have loaded, so it isn't drawn once without them and again with them. */
	let pictures = $state.raw<ReadonlyMap<string, HTMLImageElement>>();

	$effect(() => {
		const wanted = layers.flatMap(({ picture }) => (picture ? [picture] : []));
		let current = true;
		void Promise.all(
			wanted.map(async (src): Promise<[string, HTMLImageElement][]> => {
				const image = new Image();
				image.src = src;
				// One that doesn't load is left out; the other layers still show.
				return image.decode().then(
					() => [[src, image]],
					() => []
				);
			})
		).then((loaded) => {
			if (current) pictures = new Map(loaded.flat());
		});
		return () => (current = false);
	});
	$effect(() => {
		// Opaque, so what is under it is never drawn too.
		const ctx = canvas?.getContext('2d', { alpha: false });
		if (!canvas || !ctx || !pictures || !width || !height) return;
		const sharp = Math.min(window.devicePixelRatio, SHARPEST);
		canvas.width = Math.round(width * sharp);
		canvas.height = Math.round(height * sharp);
		drawPlainLayers(ctx, layers, pictures);
		onshot?.(canvas.toDataURL('image/webp', 0.85));
	});
</script>

<div class="fill" bind:clientWidth={width} bind:clientHeight={height}>
	<canvas bind:this={canvas}></canvas>
</div>

<style>
	.fill {
		position: absolute;
		inset: 0;
	}
	canvas {
		width: 100%;
		height: 100%;
	}
</style>
