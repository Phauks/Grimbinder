<script lang="ts">
	import { drawnOrder, sizeOfPiece } from '#lib/core/open-table/pieces.ts';
	import type { StreamedTable } from '#lib/core/stream/stream-table.ts';
	import { roomTablePicturePath } from '#lib/core/sync/room-table.ts';
	import PieceFace from '#lib/features/open-table/PieceFace.svelte';
	import { cornersOf, setTablePictures } from '#lib/features/open-table/piece-look.ts';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';

	/**
	 * The open table as viewers see it: the sides that are up and how many are in each pile, as large
	 * as its box allows, with nothing to press.
	 */
	interface Props {
		table: StreamedTable;
		code: string;
	}
	let { table, code }: Props = $props();
	setTablePictures((file) => roomTablePicturePath(code, file));

	let width = $state(0);
	let height = $state(0);
	const unit = $derived(Math.min(width / table.size.width, height / table.size.height));
	const pieces = $derived([...table.pieces.values()].sort(drawnOrder));
</script>

<div class="room" bind:clientWidth={width} bind:clientHeight={height}>
	<div
		class="table"
		style:--unit="{unit}px"
		style:width="{table.size.width * unit}px"
		style:height="{table.size.height * unit}px"
		data-testid="stream-open-table"
	>
		{#each pieces as piece (piece.id)}
			{@const size = sizeOfPiece(piece)}
			<div
				class="piece"
				style:left="calc({piece.x} * var(--unit))"
				style:top="calc({piece.y} * var(--unit))"
				style:--piece-width="calc({size.width} * var(--unit))"
				style:height="calc({size.height} * var(--unit))"
				style:rotate="{piece.turn * 90}deg"
				data-shape={cornersOf(piece)}
				data-testid="stream-piece"
			>
				<PieceFace {piece} />
				{#if piece.count > 1}<span class="count" style:rotate="{piece.turn * -90}deg"
						><CountBadge count={piece.count} times /></span
					>{/if}
			</div>
		{/each}
	</div>
</div>

<style>
	.room {
		display: grid;
		place-items: center;
		inline-size: 100%;
		block-size: 100%;
	}
	.table {
		position: relative;
		border-radius: calc(2 * var(--unit));
		background: var(--open-table);
		box-shadow: var(--button-ring);
	}
	.piece {
		position: absolute;
		width: var(--piece-width);
		translate: -50% -50%;
	}
	.count {
		position: absolute;
		right: -0.4rem;
		bottom: -0.4rem;
	}
</style>
