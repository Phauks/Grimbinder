<script lang="ts">
	// One layer of particles. Only a new count makes new squares; every other setting is a number
	// the shader reads (gl/particle-shader.ts).
	import { untrack } from 'svelte';
	import { T, useTask, useThrelte } from '@threlte/core';
	import {
		Color,
		CustomBlending,
		DoubleSide,
		OneFactor,
		OneMinusSrcAlphaFactor,
		ShaderMaterial,
		Vector2,
		Vector4,
		type IUniform
	} from 'three';
	import { LAYERS, type Layer } from '#lib/core/backgrounds/layers.ts';
	import type { SkyUniforms } from '../gl/layer-shader.ts';
	import { PARTICLE_FRAGMENT, PARTICLE_VERTEX, particleSquares } from '../gl/particle-shader.ts';

	let { layer, sky, order }: { layer: Layer; sky: SkyUniforms; order: number } = $props();
	const { renderer } = useThrelte();
	const u = {
		uTime: untrack(() => sky.uTime),
		uRes: { value: new Vector2(1, 1) },
		uDir: { value: new Vector2() },
		uPath: { value: 0 },
		uLook: { value: 0 },
		uM: { value: new Vector4() },
		uN: { value: new Vector4() },
		uW: { value: new Vector4() },
		uA: { value: new Color() },
		uB: { value: new Color() }
	} satisfies Record<string, IUniform>;
	const material = new ShaderMaterial({
		uniforms: u,
		vertexShader: PARTICLE_VERTEX,
		fragmentShader: PARTICLE_FRAGMENT,
		transparent: true,
		depthTest: false,
		depthWrite: false,
		side: DoubleSide,
		blending: CustomBlending,
		blendSrc: OneFactor
	});
	/** Where a choice's value is among its options, as the shader numbers them. */
	const place = (id: string) => {
		const param = LAYERS.particles.params.find((p) => p.id === id);
		return param?.type === 'choice'
			? Object.keys(param.options).indexOf(String(layer.params[id]))
			: 0;
	};
	const count = $derived(Number(layer.params.count));
	const geometry = $derived(particleSquares(count));

	$effect.pre(() => {
		const { params } = layer;
		const n = (id: string) => Number(params[id]);
		const towards = (n('towards') * Math.PI) / 180;
		u.uDir.value.set(Math.sin(towards), Math.cos(towards));
		u.uPath.value = place('path');
		u.uLook.value = place('look');
		u.uM.value.set(n('size') / 1000, n('vary'), n('far'), n('speed'));
		u.uN.value.set(n('sway'), n('twinkle'), params.fade ? 1 : 0, n('strength'));
		u.uW.value.set(n('arms'), n('twist'), n('spin'), params.low ? 1 : 0);
		u.uA.value.set(String(params.colour));
		u.uB.value.set(String(params.second));
		material.blendDst = params.glows ? OneFactor : OneMinusSrcAlphaFactor;
	});
	useTask(() => void renderer.getDrawingBufferSize(u.uRes.value), { autoInvalidate: false });
	$effect(() => () => material.dispose());
</script>

<T.Mesh frustumCulled={false} renderOrder={order}>
	<T is={geometry} dispose />
	<T is={material} />
</T.Mesh>
