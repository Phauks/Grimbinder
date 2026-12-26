<script lang="ts">
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import type { MovingChoice } from '#lib/core/backgrounds/moving.ts';
	import { STILL_BACKGROUNDS, stillCss, type StillChoice } from '#lib/core/backgrounds/still.ts';
	import MovingBackdrop from './moving/MovingBackdrop.svelte';

	/**
	 * The board's background and vignette, on the board behind everything and in the Board
	 * settings preview (Trevor, 2026-10-20: changes show without leaving Settings).
	 */
	interface Props {
		/** An image background: the device's image or the script's link. */
		url?: string;
		/** A still background (M72), when there is no image. */
		preset?: StillChoice;
		/** An animated background (M43), when there is no image or still one. */
		moving?: MovingChoice;
		/** Someone's own layers (M201), when there is none of the others. */
		layers?: readonly Layer[];
		/** Its layers are being made on the builder (MovingBackdrop's `own`). */
		own?: boolean;
		/** The vignette's strength, or undefined while it is off. */
		vignette?: number;
		/** Fills its positioned parent (the preview) instead of the whole screen. */
		contained?: boolean;
		/**
		 * The grim cover's copy (MovingBackdrop's `cover`), under the dialogs' own dim so the
		 * cover's logo and text stand out on any background (Trevor, 2026-11-16: option C).
		 */
		cover?: boolean;
	}

	let {
		url,
		preset,
		moving,
		layers,
		own = false,
		vignette,
		contained = false,
		cover = false
	}: Props = $props();
	const drawn = $derived(!!(url || preset || moving || layers));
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
{:else if preset}
	<div
		class="backdrop preset"
		data-board-picture
		class:contained
		data-testid={contained ? 'preview-background' : 'board-background'}
		data-preset={preset.id}
		style:background={stillCss(preset)}
		style:--dim={STILL_BACKGROUNDS[preset.id].dim}
	></div>
{:else if moving || layers}
	<MovingBackdrop choice={moving} {layers} {own} {contained} {cover} />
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
		inset: 0 var(--beside-end, 0rem) var(--beside-bottom, 0rem) 0;
		z-index: var(--z-backdrop);
		background: center / cover no-repeat;
		filter: brightness(0.45) saturate(0.85);
		pointer-events: none;
	}
	/* Still backgrounds are drawn for the board already: only dimmed a little, and light
	   parchment more, so it never washes out the seat names. */
	.backdrop.preset {
		filter: brightness(var(--dim));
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
		inset: 0 var(--beside-end, 0rem) var(--beside-bottom, 0rem) 0;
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
