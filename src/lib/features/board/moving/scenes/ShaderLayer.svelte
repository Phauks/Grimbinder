<script lang="ts">
	// A shader someone wrote (core/backgrounds/shader-check.ts), drawn into a surface of its own.
	// What reaches the board follows it at a limited speed, whatever the shader does, so it can't
	// flash; and it stops where it is on a device that can't keep up (SceneClock.tooSlow).
	import { untrack } from 'svelte';
	import { T, useTask, useThrelte } from '@threlte/core';
	import {
		Color,
		CustomBlending,
		HalfFloatType,
		LinearFilter,
		Mesh,
		OneFactor,
		OneMinusSrcAlphaFactor,
		OrthographicCamera,
		PlaneGeometry,
		Scene,
		ShaderMaterial,
		Vector2,
		WebGLRenderTarget,
		type IUniform
	} from 'three';
	import { shaderName } from '#lib/core/backgrounds/shader-check.ts';
	import type { ShaderSource } from '#lib/core/backgrounds/shader-layer.ts';
	import type { Params } from '#lib/core/backgrounds/params.ts';
	import { useClock } from '../gl/clock.ts';
	import { LIMIT, shaderText } from '../gl/shader-text.ts';
	import { shaderGuard } from '../shader-guard.svelte.ts';

	interface Props {
		shader: ShaderSource;
		params: Params;
		/** How many shaders the background has: the light they may change is shared. */
		among: number;
		order: number;
	}
	let { shader, params, among, order }: Props = $props();

	/**
	 * How much of the way from black to white a dot may go in a second, up and down together,
	 * measured as light. A flash is a change of a tenth and back (WCAG 2.3.1, which allows three a
	 * second: https://www.w3.org/TR/WCAG22/#dfn-general-flash-and-red-flash-thresholds), so this
	 * leaves room for one and a half, or three where the shader is see-through over white.
	 */
	const LIGHT_A_SECOND = 0.3;
	/** Of the smoky layers' own sharpness: a shader is the most work there is. */
	const SHARPNESS = 0.75;
	const VERTEX = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';

	const { renderer, shouldRender, invalidate } = useThrelte();
	const clock = useClock();
	const res = new Vector2(1, 1);
	const full = new Vector2();
	const surface = () =>
		new WebGLRenderTarget(1, 1, {
			depthBuffer: false,
			minFilter: LinearFilter,
			magFilter: LinearFilter,
			type: HalfFloatType
		});
	const flat = { depthTest: false, depthWrite: false };

	const uniforms: Record<string, IUniform> = untrack(() => ({
		uTime: { value: 0 },
		uRes: { value: res },
		...Object.fromEntries(
			shader.settings.map(({ id, type }) => [
				shaderName(id),
				{ value: type === 'colour' ? new Color() : 0 }
			])
		)
	}));
	const text = untrack(() => shaderText(shader));
	const drawing = new ShaderMaterial({
		...flat,
		uniforms,
		vertexShader: VERTEX,
		fragmentShader: text ?? 'void main(){ gl_FragColor = vec4(0.); }'
	});
	const limit = new ShaderMaterial({
		...flat,
		uniforms: {
			uNew: { value: null },
			uOld: { value: null },
			uRes: { value: res },
			uMost: { value: 1 }
		},
		vertexShader: VERTEX,
		fragmentShader: LIMIT
	});
	const show = new ShaderMaterial({
		...flat,
		uniforms: { map: { value: null } },
		transparent: true,
		blending: CustomBlending,
		blendSrc: OneFactor,
		blendDst: OneMinusSrcAlphaFactor,
		vertexShader:
			'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
		fragmentShader: `uniform sampler2D map; varying vec2 vUv;
void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(pow(max(c.rgb, 0.), vec3(1./2.2)), c.a); }`
	});
	const plane = new PlaneGeometry(2, 2);
	const scene = new Scene();
	const quad = new Mesh(plane, drawing);
	quad.frustumCulled = false;
	scene.add(quad);
	const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
	const fresh = surface();
	let now = surface();
	let before = surface();

	$effect.pre(() => {
		for (const { id, type } of shader.settings) {
			const uniform = uniforms[shaderName(id)];
			if (type === 'colour') (uniform.value as Color).set(String(params[id]));
			else uniform.value = params[id];
		}
		invalidate();
	});

	let last = 0;
	function draw(): void {
		renderer.getDrawingBufferSize(full);
		const s = SHARPNESS * clock.bgScale;
		const w = Math.max(1, Math.round(full.x * s));
		const h = Math.max(1, Math.round(full.y * s));
		const at = performance.now();
		// Held still, only someone changing a setting draws it again: at once.
		const first = !last || clock.still;
		[now, before] = [before, now];
		// The last picture keeps its size, so a change of sharpness isn't a jump past the limit.
		for (const target of [fresh, now])
			if (target.width !== w || target.height !== h) target.setSize(w, h);
		res.set(w, h);
		uniforms.uTime.value = clock.t;
		const was = renderer.getRenderTarget();
		quad.material = drawing;
		renderer.setRenderTarget(fresh);
		renderer.render(scene, camera);
		limit.uniforms.uNew.value = fresh.texture;
		limit.uniforms.uOld.value = before.texture;
		limit.uniforms.uMost.value = first
			? 1
			: (LIGHT_A_SECOND / among) * Math.min(0.1, (at - last) / 1000);
		quad.material = limit;
		renderer.setRenderTarget(now);
		renderer.render(scene, camera);
		renderer.setRenderTarget(was);
		show.uniforms.map.value = now.texture;
		last = at;
	}
	useTask(
		() => {
			if (text && shouldRender() && !(clock.tooSlow && last)) draw();
		},
		{ autoInvalidate: false }
	);

	$effect(() => {
		const stop = shaderGuard.start(untrack(() => shader.code));
		const canvas = renderer.domElement;
		const lost = () => shaderGuard.lost();
		canvas.addEventListener('webglcontextlost', lost);
		return () => {
			canvas.removeEventListener('webglcontextlost', lost);
			stop();
			for (const made of [drawing, limit, show, plane, fresh, now, before]) made.dispose();
		};
	});
</script>

<T.Mesh frustumCulled={false} renderOrder={order}>
	<T.PlaneGeometry args={[2, 2]} />
	<T is={show} />
</T.Mesh>
