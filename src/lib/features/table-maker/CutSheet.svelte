<script lang="ts">
	import type { PieceFace } from '#lib/core/open-table/pieces.ts';
	import { keptPictures } from '#lib/features/open-table/kept-pictures.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import NumberSelect from '#lib/ui/primitives/NumberSelect.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { keepPicture } from './pick-pictures.ts';
	import PickPictures from './PickPictures.svelte';

	/** One picture with many cards on it, in rows: where it is cut, and how many of them are cards. */
	let { room, onCut }: { room: number; onCut: (fronts: PieceFace[]) => void } = $props();

	/** The most squares a file's sheet has (core's loaded.ts). */
	const MOST = 100;
	let file = $state<string>();
	// The usual sheet of cards.
	let columns = $state(10);
	let rows = $state(7);
	let wanted = $state<number>();
	const squares = $derived(columns * rows);
	const most = $derived(Math.min(squares, room));
	const count = $derived(Math.min(wanted ?? most, most));

	async function pick([sheet]: File[]) {
		try {
			file = await keepPicture(sheet!, 'sheet');
		} catch {
			toast(t('table-maker.notPicture', { count: 1 }));
		}
	}
	function cut() {
		const sheet = file;
		if (!sheet) return;
		onCut(
			Array.from({ length: count }, (_, at) => ({
				picture: { file: sheet, square: { columns, rows, at } }
			}))
		);
	}
</script>

<div class="cut" data-testid="table-maker-sheet">
	<div class="sheet" style:--columns={columns} style:--rows={rows}>
		{#if file}
			<div class="picture">
				<img src={keptPictures.urlOf(file)} alt="" />
				<span class="lines"
					>{#each { length: squares }, at (at)}<span class:out={at >= count}></span>{/each}</span
				>
			</div>
		{:else}
			<NoneState icon="layerPicture" text={t('table-maker.noSheet')} />
		{/if}
	</div>
	<div class="fields">
		<PickPictures
			label={t(file ? 'table-maker.changePicture' : 'table-maker.pickSheet')}
			onPick={pick}
			testid="table-maker-sheet-file"
		/>
		<div class="numbers">
			<NumberSelect
				label={t('table-maker.across')}
				value={columns}
				min={1}
				max={Math.min(20, Math.floor(MOST / rows))}
				onchange={(next) => (columns = next)}
				testid="table-maker-across"
			/>
			<NumberSelect
				label={t('table-maker.down')}
				value={rows}
				min={1}
				max={Math.min(20, Math.floor(MOST / columns))}
				onchange={(next) => (rows = next)}
				testid="table-maker-down"
			/>
		</div>
		<NumberSelect
			label={t('table-maker.cards')}
			value={count}
			min={1}
			max={most}
			onchange={(next) => (wanted = next)}
			testid="table-maker-sheet-count"
		/>
		<Button icon="add" variant="accent" disabled={!file} onclick={cut} data-testid="table-maker-cut"
			>{t('table-maker.cut', { count })}</Button
		>
	</div>
</div>

<style>
	.cut {
		display: grid;
		--sheet-height: 36dvh;
		align-items: start;
		gap: var(--space-4);
		padding: var(--space-4);
	}
	/* As large before there is a picture as after, so nothing moves. */
	.sheet {
		display: grid;
		place-items: center;
		height: var(--sheet-height);
		min-width: 0;
		border: var(--card-border);
		border-radius: var(--radius-md);
	}
	.picture {
		position: relative;
		max-width: 100%;
		max-height: 100%;
	}
	img {
		display: block;
		max-width: 100%;
		max-height: var(--sheet-height);
	}
	.lines {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template: repeat(var(--rows), 1fr) / repeat(var(--columns), 1fr);
	}
	.lines > span {
		outline: 1px solid var(--accent); /* px-ok: hairline */
	}
	.lines > .out {
		background: var(--surface);
		opacity: 0.75;
	}
	@media (min-width: 56rem) {
		.cut {
			--sheet-height: 70dvh;
			grid-template-columns: minmax(0, 1fr) 23rem;
		}
	}
	.fields {
		display: grid;
		justify-items: start;
		gap: var(--space-4);
		max-width: 23rem;
	}
	.numbers {
		display: flex;
		gap: var(--space-3);
	}
</style>
