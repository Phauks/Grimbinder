<script lang="ts">
	import type { Component, ComponentProps } from 'svelte';
	import {
		layersFallback,
		layersMove,
		layersPlain,
		type Layer
	} from '#lib/core/backgrounds/layers.ts';
	import type { SkyAsks } from '#lib/core/backgrounds/sky.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';
	import type MovingCanvasType from './MovingCanvas.svelte';
	import PlainCanvas from './PlainCanvas.svelte';
	import { shaderGuard } from './shader-guard.svelte.ts';
	import { movingMotion } from './motion.svelte.ts';
	import { overlayOpen, watchOverlays } from '#lib/ui/overlay-open.svelte.ts';

	/**
	 * A background made of layers (M201), on the board or in a preview.
	 * One of still colours, glows and pictures is drawn once on a plain canvas; for the others,
	 * three.js is only loaded once one is shown. Until it is, and on a device without WebGL, a still blend of the scene's
	 * own colours stands in. It holds still while animations are off on this device, and stops
	 * while the app is hidden or, behind the board, while a dialog covers it or others' cameras
	 * show: the two together are the most a device is asked to draw (Trevor, 2026-12-24).
	 */
	interface Props {
		layers: readonly Layer[];
		/** Being made on the builder, where the Shaders setting leaves its shaders alone. */
		own?: boolean;
		/** Fills its positioned parent (a preview) instead of the whole screen. */
		contained?: boolean;
		/** The grim cover's copy, drawn over every dialog, so none of them holds it still. */
		cover?: boolean;
		/** Holds it still whatever this device's animations say. */
		held?: boolean;
		/** Told a picture of it each time it is drawn (LayerThumbs.svelte). */
		onshot?: (url: string) => void;
		/** A preview's asks for a strike or a shooting star now. */
		asked?: SkyAsks;
	}
	let {
		layers: given,
		own = false,
		contained = false,
		cover = false,
		held = false,
		onshot,
		asked
	}: Props = $props();

	/** Without the shaders this device leaves out. */
	const layers = $derived(
		given.filter(({ shader }) => !shader || shaderGuard.draws(shader.code, own))
	);
	const plain = $derived(layersPlain(layers));
	const still = $derived(held || !animationsOn() || !layersMove(layers));
	/** A still stand-in: its first two colours, top to bottom. */
	const fallback = $derived(`linear-gradient(${layersFallback(given).join(', ')})`);

	let hidden = $state(typeof document !== 'undefined' && document.hidden);
	$effect(() => {
		const seen = () => (hidden = document.hidden);
		document.addEventListener('visibilitychange', seen);
		return () => document.removeEventListener('visibilitychange', seen);
	});
	const behind = $derived(!contained && !cover);
	$effect(() => (behind ? watchOverlays() : undefined));
	const gameCall = gameCallOf();
	const paused = $derived(hidden || (behind && (overlayOpen() || !!gameCall?.showsCameras)));

	let MovingCanvas = $state.raw<Component<ComponentProps<typeof MovingCanvasType>>>();
	let failed = $state(false);
	$effect(() => {
		if (plain || MovingCanvas || failed) return;
		if (!hasWebGL()) {
			failed = true;
			return;
		}
		import('./MovingCanvas.svelte')
			.then((module) => (MovingCanvas = module.default))
			.catch(() => (failed = true));
	});

	function hasWebGL(): boolean {
		try {
			const canvas = document.createElement('canvas');
			return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
		} catch {
			return false;
		}
	}
</script>

<div
	class="moving"
	data-board-picture
	class:contained
	data-testid={contained ? 'preview-background' : 'board-background'}
	data-layers={layers.length}
	data-still={still || paused ? '' : undefined}
	style:background={fallback}
	aria-hidden="true"
>
	{#if plain}
		<PlainCanvas {layers} {onshot} />
	{:else if MovingCanvas && layers.length}
		<MovingCanvas {layers} fps={movingMotion.current.fps} {still} {paused} {onshot} {asked} />
	{/if}
</div>

<style>
	/* The content's part of the screen, not a pane's beside it (BesidePane). */
	.moving {
		position: fixed;
		inset: 0 var(--beside-end, 0rem) var(--beside-bottom, 0rem) var(--beside-start, 0rem);
		z-index: var(--z-backdrop);
		overflow: hidden;
		pointer-events: none;
	}
	.contained {
		position: absolute;
		inset: 0;
	}
	.moving :global(canvas) {
		display: block;
	}
</style>
