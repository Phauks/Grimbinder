<script lang="ts">
	// A background made of layers (core/backgrounds/layers.ts), bottom first. Neighbouring smooth
	// layers are drawn together, and each layer of particles or picture on its own between them.
	import { T, useTask } from '@threlte/core';
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import {
		meteorSoon,
		startSky,
		stepSky,
		strikeSoon,
		type SkyAsks
	} from '#lib/core/backgrounds/sky.ts';
	import { useClock } from '../gl/clock.ts';
	import { isSmooth, skyUniforms } from '../gl/layer-shader.ts';
	import ParticleLayer from './ParticleLayer.svelte';
	import PictureLayer from './PictureLayer.svelte';
	import ShaderLayer from './ShaderLayer.svelte';
	import SmoothLayers from './SmoothLayers.svelte';

	let { layers, asked }: { layers: readonly Layer[]; asked?: SkyAsks } = $props();
	const clock = useClock();
	const sky = skyUniforms();

	/** The layers in the groups they are drawn in: smooth ones side by side, others alone. */
	const runs = $derived.by(() => {
		const out: Layer[][] = [];
		for (const layer of layers) {
			const last = out.at(-1);
			if (last && isSmooth(layer) && isSmooth(last[0])) last.push(layer);
			else out.push([layer]);
		}
		return out;
	});
	const shaders = $derived(layers.filter(({ kind }) => kind === 'shader').length);
	const aMinute = (kind: Layer['kind']) =>
		Number(layers.find((l) => l.kind === kind)?.params.perMinute ?? 0);

	const now = startSky(clock.t);
	/** The asks already answered. */
	const answered = { lightning: 0, meteors: 0 };
	useTask(
		() => {
			sky.uTime.value = clock.t;
			if (asked && asked.lightning !== answered.lightning) {
				answered.lightning = asked.lightning;
				strikeSoon(now);
			}
			if (asked && asked.meteors !== answered.meteors) {
				answered.meteors = asked.meteors;
				meteorSoon(now);
			}
			stepSky(now, clock.t, aMinute('lightning'), aMinute('meteors'));
			sky.uFlash.value.set(now.lit, now.bolt, now.at, now.shape);
			sky.uMeteor.value.set(...now.meteor);
		},
		{ autoInvalidate: false }
	);
</script>

<T.OrthographicCamera makeDefault position={[0, 0, 5]} />
{#each runs as run, order (`${order}:${run[0].kind}`)}
	{#if isSmooth(run[0])}<SmoothLayers layers={run} {sky} {order} />
	{:else if run[0].kind === 'picture'}<PictureLayer layer={run[0]} {sky} {order} />
	{:else if run[0].shader}
		{#key JSON.stringify(run[0].shader)}
			<ShaderLayer shader={run[0].shader} params={run[0].params} among={shaders} {order} />
		{/key}
	{:else}<ParticleLayer layer={run[0]} {sky} {order} />{/if}
{/each}
