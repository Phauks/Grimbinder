<script lang="ts">
	import { drawLaurelShape, LAUREL_COLOURS } from '#lib/core/frames/index.ts';
	import { shapeOfStrokes, type Point } from '#lib/core/frames/drawn-shape.ts';
	import type { Path } from '#lib/core/frames/path.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import FrameDrawing from '#lib/ui/seating/FrameDrawing.svelte';

	/**
	 * Draws a shape for a laurel (M245): each stroke closes on itself and is filled, and both halves
	 * can be drawn at once. How it comes out on a laurel shows beside the pad as it is drawn.
	 */
	interface Props {
		open?: boolean;
		ondrawn: (shape: Path) => void;
	}
	let { open = $bindable(false), ondrawn }: Props = $props();

	/** The pad's side, in its own units. */
	const SIDE = 100;
	let pad = $state<SVGSVGElement>();
	let strokes = $state.raw<readonly (readonly Point[])[]>([]);
	let live = $state.raw<readonly Point[]>([]);
	let pointer: number | undefined;
	let both = $state(true);

	const shape = $derived(shapeOfStrokes(strokes, SIDE, both));
	const lines = $derived(live.length ? [...strokes, live] : strokes);
	const line = (points: readonly Point[], mirrored = false) =>
		`M${points.map(([x, y]) => `${(mirrored ? SIDE - x : x).toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
	const result = $derived({
		id: 'drawn',
		name: '',
		drawing: shape ? drawLaurelShape('drawn', { drawn: shape }, LAUREL_COLOURS.gold) : []
	});

	$effect(() => {
		if (open) strokes = [];
	});

	function point(event: PointerEvent): Point {
		const box = pad!.getBoundingClientRect();
		const within = (n: number) => Math.min(SIDE, Math.max(0, n * SIDE));
		return [
			within((event.clientX - box.left) / box.width),
			within((event.clientY - box.top) / box.height)
		];
	}
	function down(event: PointerEvent) {
		if (pointer !== undefined || (event.pointerType === 'mouse' && event.button !== 0)) return;
		event.preventDefault();
		pointer = event.pointerId;
		pad!.setPointerCapture(pointer);
		live = [point(event)];
	}
	function move(event: PointerEvent) {
		if (event.pointerId === pointer) live = [...live, point(event)];
	}
	function up(event: PointerEvent) {
		if (event.pointerId !== pointer) return;
		pointer = undefined;
		if (live.length > 2) strokes = [...strokes, live];
		live = [];
	}
</script>

<Dialog bind:open title={t('laurel-builder.draw')}>
	<div class="both">
		<svg
			bind:this={pad}
			class="pad"
			viewBox="0 0 {SIDE} {SIDE}"
			role="img"
			aria-label={t('laurel-builder.pad')}
			data-testid="shape-pad"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={up}
		>
			{#if both}<path class="middle" d="M{SIDE / 2} 0V{SIDE}" />{/if}
			{#each lines as points, i (i)}
				<path class="stroke" d={line(points)} />
				{#if both}<path class="stroke" d={line(points, true)} />{/if}
			{/each}
		</svg>
		<div class="result"><FrameDrawing frame={result} /></div>
	</div>
	<div class="row">
		<Toggle label={t('laurel-builder.bothHalves')} checked={both} onChange={(on) => (both = on)} />
		<Button icon="undo" disabled={!strokes.length} onclick={() => (strokes = strokes.slice(0, -1))}
			>{t('common.undo')}</Button
		>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => {
				if (shape) ondrawn(shape);
				open = false;
			}}
			disabled={!shape}
		/>
	{/snippet}
</Dialog>

<style>
	.both {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 22%;
		align-items: center;
		gap: var(--space-3);
	}
	.pad {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		border: var(--control-border);
		border-radius: var(--radius-md);
		background: var(--surface-sunken, var(--surface));
		cursor: crosshair;
		/* The pad owns every touch: no scrolling or zooming while drawing. */
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}
	.result {
		aspect-ratio: 1;
	}
	.stroke {
		fill: var(--accent);
		fill-opacity: 0.35;
		stroke: var(--accent);
		stroke-width: 1.2;
		stroke-linejoin: round;
	}
	.middle {
		stroke: var(--on-surface-muted);
		stroke-width: 0.4;
		stroke-dasharray: 2 2;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-block-start: var(--space-3);
	}
</style>
