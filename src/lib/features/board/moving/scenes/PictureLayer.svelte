<script lang="ts">
	// Someone's own picture in a background, held in its file, never fetched.
	import { untrack } from 'svelte';
	import { T, useTask, useThrelte } from '@threlte/core';
	import {
		RepeatWrapping,
		ShaderMaterial,
		TextureLoader,
		Vector2,
		Vector4,
		type IUniform,
		type Texture
	} from 'three';
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import type { SkyUniforms } from '../gl/layer-shader.ts';

	let { layer, sky, order }: { layer: Layer; sky: SkyUniforms; order: number } = $props();
	const { renderer, invalidate } = useThrelte();
	const u = {
		uTime: untrack(() => sky.uTime),
		uRes: { value: new Vector2(1, 1) },
		uMap: { value: null as Texture | null },
		/** Across, up, size and turn. */
		uM: { value: new Vector4() },
		/** Width over height, and strength once it has loaded. */
		uShape: { value: new Vector2(1, 0) },
		/** Over the whole board, like wallpaper, rather than once. */
		uRepeat: { value: 0 }
	} satisfies Record<string, IUniform>;
	const material = new ShaderMaterial({
		uniforms: u,
		transparent: true,
		depthTest: false,
		depthWrite: false,
		vertexShader: /* glsl */ `
uniform vec2 uRes, uShape; uniform vec4 uM; uniform float uTime, uRepeat; varying vec2 vUv;
void main(){
  float a = uTime*uM.w*.5, m = min(uRes.x, uRes.y);
  vec2 q = position.xy*uM.z*.5*(uShape.x > 1. ? vec2(1., 1./uShape.x) : vec2(uShape.x, 1.));
  vUv = uv;
  if (uRepeat > .5) {
    vec2 tile = m*uM.z*vec2(1., 1./uShape.x);
    vUv = (position.xy*uRes*.5 - uM.xy*m)/tile + .5;
    gl_Position = vec4(position.xy, 0., 1.);
    return;
  }
  gl_Position = vec4((mat2(cos(a), -sin(a), sin(a), cos(a))*q + uM.xy)*2.*m/uRes, 0., 1.);
}`,
		fragmentShader: /* glsl */ `
uniform sampler2D uMap; uniform vec2 uShape; varying vec2 vUv;
void main(){ vec4 c = texture2D(uMap, vUv); gl_FragColor = vec4(c.rgb, c.a*uShape.y); }`
	});
	let loaded = $state.raw<Texture>();
	const picture = $derived(layer.picture);
	$effect(() => {
		if (!picture) return;
		let current = true;
		const texture = new TextureLoader().load(picture, () => {
			texture.wrapS = texture.wrapT = RepeatWrapping;
			if (current) loaded = texture;
		});
		return () => {
			current = false;
			loaded = undefined;
			texture.dispose();
		};
	});
	$effect(() => {
		const { params } = layer;
		const image = loaded?.image as HTMLImageElement | undefined;
		u.uMap.value = loaded ?? null;
		u.uM.value.set(
			Number(params.x) / 2,
			Number(params.y) / 2,
			Number(params.size),
			Number(params.turn)
		);
		u.uRepeat.value = params.repeat ? 1 : 0;
		u.uShape.value.set(
			image ? image.width / image.height : 1,
			loaded ? Number(params.strength) : 0
		);
		invalidate();
	});
	useTask(() => void renderer.getDrawingBufferSize(u.uRes.value), { autoInvalidate: false });
	$effect(() => () => material.dispose());
</script>

<T.Mesh frustumCulled={false} renderOrder={order}>
	<T.PlaneGeometry args={[2, 2]} />
	<T is={material} />
</T.Mesh>
