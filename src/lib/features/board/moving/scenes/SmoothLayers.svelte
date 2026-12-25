<script lang="ts">
	// A run of smooth layers (gl/layer-shader.ts), drawn together: the bottom ones behind
	// everything, and any over a particle or picture layer in their place above it.
	import { untrack } from 'svelte';
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import FullscreenShader from '../gl/FullscreenShader.svelte';
	import {
		LAYER_FRAGMENT,
		layerUniforms,
		setLayers,
		type SkyUniforms
	} from '../gl/layer-shader.ts';

	let { layers, sky, order }: { layers: readonly Layer[]; sky: SkyUniforms; order: number } =
		$props();
	const uniforms = untrack(() => layerUniforms(sky, order === 0));
	$effect.pre(() => setLayers(uniforms, layers));
</script>

<FullscreenShader fragment={LAYER_FRAGMENT} {uniforms} over={order === 0 ? undefined : { order }} />
