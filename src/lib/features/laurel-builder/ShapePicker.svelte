<script lang="ts">
	import { drawLaurelShape, LAUREL_COLOURS } from '#lib/core/frames/index.ts';
	import type { Path } from '#lib/core/frames/path.ts';
	import { PIECES } from '#lib/core/frames/pieces.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import FrameDrawing from '#lib/ui/seating/FrameDrawing.svelte';
	import DrawShapeDialog from './DrawShapeDialog.svelte';
	import type { LaurelList } from './laurel-list.svelte.ts';
	import { shapeOfSvg } from './svg-shape.ts';

	/**
	 * What a ring or a piece draws (M245): the app's shapes and then the player's own as tiles, and
	 * the two ways to add one, drawn here or from an SVG file.
	 */
	let { list, shape }: { list: LaurelList; shape: string } = $props();
	let input = $state<HTMLInputElement>();
	let drawing = $state(false);

	const tiles = $derived([
		...Object.entries(PIECES).map(([id, name]) => ({ id, name })),
		...Object.keys(list.shapes).map((id, i) => ({
			id,
			name: t('laurel-builder.ownShape', { number: i + 1 })
		}))
	]);
	const frame = (id: string) => ({
		id,
		name: '',
		drawing: drawLaurelShape(id, list.shapes, LAUREL_COLOURS.gold)
	});

	function add(path: Path | undefined) {
		if (path) list.addShape(path);
		else toast(t('laurel-builder.badShape'));
	}
	async function picked() {
		const file = input?.files?.[0];
		if (file) add(shapeOfSvg(await file.text()));
		if (input) input.value = '';
	}
</script>

<div class="picker">
	<h3 id="laurel-shape">{t('laurel-builder.shape')}</h3>
	<div class="tiles" role="group" aria-labelledby="laurel-shape">
		{#each tiles as { id, name } (id)}
			<button
				type="button"
				aria-label={name}
				title={name}
				aria-pressed={id === shape}
				onclick={() => list.change({ shape: id })}><FrameDrawing frame={frame(id)} /></button
			>
		{/each}
	</div>
	<div class="own">
		<Button icon="edit" disabled={list.shapesFull} onclick={() => (drawing = true)}
			>{t('laurel-builder.draw')}</Button
		>
		<Button icon="uploadFile" disabled={list.shapesFull} onclick={() => input?.click()}
			>{t('laurel-builder.fromFile')}</Button
		>
	</div>
	<input
		bind:this={input}
		type="file"
		accept=".svg,image/svg+xml"
		aria-label={t('laurel-builder.shapeFile')}
		hidden
		onchange={picked}
	/>
</div>

<DrawShapeDialog bind:open={drawing} ondrawn={add} />

<style>
	.picker {
		display: grid;
		gap: var(--space-2);
	}
	h3 {
		margin: 0;
		font-size: 0.95rem;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--tap-target), 1fr));
		gap: var(--space-1);
	}
	button {
		aspect-ratio: 1;
		min-width: 0;
		padding: 8%;
		border: var(--control-border);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		cursor: pointer;
	}
	button[aria-pressed='true'] {
		border-color: var(--accent-edge);
		background: var(--surface-selected);
	}
	.own {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
