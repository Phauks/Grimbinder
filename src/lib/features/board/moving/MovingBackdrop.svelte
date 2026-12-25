<script lang="ts">
	import type { Component, ComponentProps } from 'svelte';
	import { layersFallback, layersMove, type Layer } from '#lib/core/backgrounds/layers.ts';
	import { MOVING_BACKGROUNDS, type MovingChoice } from '#lib/core/backgrounds/moving.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { animationsOn } from '#lib/ui/animations.svelte.ts';
	import type MovingCanvasType from './MovingCanvas.svelte';
	import { shaderGuard } from './shader-guard.svelte.ts';
	import { movingMotion } from './motion.svelte.ts';
	import { overlayOpen, watchOverlays } from '#lib/ui/overlay-open.svelte.ts';

	/**
	 * A moving background (M43) or one made of layers (M201), on the board or in a preview.
	 * three.js is only loaded once one is shown. Until it is, and on a device without WebGL, a still blend of the scene's
	 * own colours stands in. It holds still while animations are off on this device, and stops
	 * while the app is hidden or, behind the board, while a dialog covers it or others' cameras
	 * show: the two together are the most a device is asked to draw (Trevor, 2026-12-24).
	 */
	interface Props {
		choice?: MovingChoice;
		/** Someone's own layers, when there is no `choice`. */
		layers?: readonly Layer[];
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
	}
	let {
		choice,
		layers: given,
		own = false,
		contained = false,
		cover = false,
		held = false,
		onshot
	}: Props = $props();

	/** Without the shaders this device leaves out. */
	const layers = $derived(
		given?.filter(({ shader }) => !shader || shaderGuard.draws(shader.code, own))
	);
	const still = $derived(held || !animationsOn() || (!!layers && !layersMove(layers)));
	/** A still stand-in: the scene's first two colours, top to bottom. */
	const fallback = $derived.by(() => {
		if (!choice) return `linear-gradient(${layersFallback(given ?? []).join(', ')})`;
		const colours = MOVING_BACKGROUNDS[choice.id].params
			.filter((p) => p.type === 'colour')
			.map((p) => String(choice.params[p.id]));
		return `linear-gradient(${colours[0]}, ${colours[1] ?? colours[0]})`;
	});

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
		if (MovingCanvas || failed) return;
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
	data-moving={choice?.id}
	data-layers={layers?.length}
	data-still={still || paused ? '' : undefined}
	style:background={fallback}
	aria-hidden="true"
>
	{#if MovingCanvas && (choice || layers?.length)}
		<MovingCanvas {choice} {layers} fps={movingMotion.current.fps} {still} {paused} {onshot} />
	{/if}
</div>

<style>
	/* The content's part of the screen, not a pane's beside it (BesidePane). */
	.moving {
		position: fixed;
		inset: 0 var(--beside-end, 0rem) var(--beside-bottom, 0rem) 0;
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
