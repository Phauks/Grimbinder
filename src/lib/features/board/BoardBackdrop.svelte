<script lang="ts">
	import { dissolve } from '#lib/ui/motion.ts';
	import { layersAt, type Layer } from '#lib/core/backgrounds/layers.ts';
	import type { SkyAsks } from '#lib/core/backgrounds/sky.ts';
	import MovingBackdrop from './moving/MovingBackdrop.svelte';

	/**
	 * The board's background and vignette, on the board behind everything and in the Board
	 * settings preview (Trevor, 2026-10-20: changes show without leaving Settings).
	 */
	interface Props {
		/** An image background: the device's image or the script's link. */
		url?: string;
		/** Someone's own layers (M201), when there is no image. */
		layers?: readonly Layer[];
		/** Its layers are being made on the builder (MovingBackdrop's `own`). */
		own?: boolean;
		/** It is night in the game, so the layers for the night show and the day's don't. */
		night?: boolean;
		/** The vignette's strength, or undefined while it is off. */
		vignette?: number;
		/** Fills its positioned parent (the preview) instead of the whole screen. */
		contained?: boolean;
		/**
		 * The grim cover's copy (MovingBackdrop's `cover`), under the dialogs' own dim so the
		 * cover's logo and text stand out on any background (Trevor, 2026-11-16: option C).
		 */
		cover?: boolean;
		/** A preview's asks for a strike or a shooting star now (LayeredPreview). */
		asked?: SkyAsks;
	}

	let {
		url,
		layers,
		own = false,
		night = false,
		vignette,
		contained = false,
		cover = false,
		asked
	}: Props = $props();
	const drawn = $derived(!!(url || layers));
	const now = $derived(layers && layersAt(layers, night));
	/** Whether it looks any different at night, so only then does nightfall fade one into the other. */
	const nightly = $derived(night && now !== layers);
</script>

<!-- The whole screen, under the toolbar and the safe areas too (Trevor, 2026-10-18). -->
{#if url}
	<div
		class="backdrop"
		data-board-picture
		class:contained
		data-testid={contained ? 'preview-background' : 'board-background'}
		style:background-image={`url("${url}")`}
	></div>
{:else if layers}
	{#key nightly}<div class="time" data-board-picture class:contained transition:dissolve>
			<MovingBackdrop layers={now ?? layers} {own} {contained} {cover} {asked} />
		</div>{/key}
{/if}
{#if cover && drawn}
	<div class="dim" data-testid="cover-dim" aria-hidden="true"></div>
{/if}
<!-- The vignette darkens the background towards the screen's edges, on every background
     (Trevor, 2026-10-17: its own switch and strength; 2026-10-18: noticeable, and over the
     whole screen like the background, not just the board). -->
{#if vignette !== undefined}
	<div
		class="vignette"
		class:over-picture={drawn}
		class:contained
		data-testid={contained ? 'preview-vignette' : 'vignette'}
		style:--vignette={vignette}
		aria-hidden="true"
	></div>
{/if}

<style>
	/* The content's part of the screen, not a pane's beside it (BesidePane). */
	.backdrop {
		position: fixed;
		inset: 0 var(--beside-end, 0rem) var(--beside-bottom, 0rem) var(--beside-start, 0rem);
		z-index: var(--z-backdrop);
		background: center / cover no-repeat;
		filter: brightness(0.45) saturate(0.85);
		pointer-events: none;
	}
	/* What fades at nightfall, behind the board as the layers in it are. */
	.time {
		position: relative;
		z-index: var(--z-backdrop);
	}
	.dim {
		position: fixed;
		inset: 0;
		z-index: var(--z-backdrop);
		background: var(--backdrop);
		pointer-events: none;
	}
	/* The vignette (Trevor, 2026-10-17: its own switch and strength), on every background. */
	.vignette {
		position: fixed;
		inset: 0 var(--beside-end, 0rem) var(--beside-bottom, 0rem) var(--beside-start, 0rem);
		z-index: var(--z-backdrop);
		/* Clear in the middle, darkening to the strength at the corners. */
		--vignette-part: calc(var(--vignette) * 0.6);
		--vignette-mid: rgb(var(--vignette-rgb) / var(--vignette-part)); /* colour-ok: theme's shade */
		--vignette-edge: rgb(var(--vignette-rgb) / var(--vignette)); /* colour-ok: the theme's shade */
		background: radial-gradient(
			ellipse 75% 75% at center,
			transparent 40%,
			var(--vignette-mid) 75%,
			var(--vignette-edge) 100%
		);
		pointer-events: none;
	}
	/* A picture is always dimmed towards black, whatever the theme. */
	.over-picture {
		--vignette-rgb: 0 0 0;
	}
	/* Under the preview's seats: the preview isolates its own stacking. */
	.contained {
		position: absolute;
		inset: 0;
	}
</style>
