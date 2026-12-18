<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import {
		COUCH_PARTS,
		mapUnit,
		pieceSize,
		sitPoint,
		type Piece,
		type RoomMap,
		type Sit
	} from '#lib/ui/seating/room-map.ts';
	import type { PieceArranging } from './piece-arranging.svelte.ts';

	/**
	 * The room map's furniture (plan M105), drawn faintly under the seats in the theme's own
	 * colours: couches and armchairs with a back, arms and a seam between places, chairs,
	 * floor cushions and tables, each sized from the board's shorter side. With `pieces` (in
	 * Seating) each piece can be dragged, tapped to pick it, or moved with the arrow keys.
	 */
	interface Props {
		map: RoomMap;
		board: { width: number; height: number };
		/** Seating's furniture arranging, while pieces can be moved. */
		pieces?: PieceArranging;
		/** The place a dragged seat would sit in if dropped now. */
		target?: Sit;
		/** A seat token's size in px, for the target's ring. */
		size: number;
	}

	let { map, board, pieces, target, size }: Props = $props();
	const unit = $derived(mapUnit(board));
	const targetAt = $derived(target && sitPoint(map, target, board));
	const label = (piece: Piece) => piece.name ?? t(`room.map.${piece.kind}`);
</script>

{#snippet drawing(piece: Piece, w: number, d: number)}
	{@const { arm, back, place } = COUCH_PARTS}
	<svg viewBox="0 0 {w} {d}" aria-hidden="true">
		{#if piece.kind === 'couch' || piece.kind === 'armchair'}
			<rect class="frame" width={w} height={d} rx={2.5} />
			<rect class="part" width={w} height={back} rx={2.5} />
			<rect class="part" width={arm} height={d} rx={2.5} />
			<rect class="part" x={w - arm} width={arm} height={d} rx={2.5} />
			{#each Array.from({ length: piece.places - 1 }, (_, k) => k + 1) as k (k)}
				<line class="seam" x1={arm + place * k} x2={arm + place * k} y1={back + 2} y2={d - 2} />
			{/each}
		{:else if piece.kind === 'chair'}
			<rect class="frame" y={d * 0.12} width={w} height={d * 0.88} rx={3} />
			<rect class="part" x={w * 0.06} width={w * 0.88} height={d * 0.24} rx={2} />
		{:else if piece.kind === 'cushion'}
			<rect class="frame" width={w} height={d} rx={w * 0.34} />
		{:else}
			<rect class="frame table" width={w} height={d} rx={d * 0.28} />
		{/if}
	</svg>
	{#if piece.name && (piece.kind === 'couch' || piece.kind === 'armchair' || piece.kind === 'table')}
		<span
			class="name"
			class:on-back={piece.kind !== 'table'}
			class:flip={piece.turn >= 135 && piece.turn <= 225}
			style:--back="{(back / d) * 100}%"
			aria-hidden="true">{piece.name}</span
		>
	{/if}
{/snippet}

{#if unit > 0 && map.pieces.length}
	<div class="room-map" class:arranging={pieces !== undefined} data-testid="room-map">
		{#each map.pieces as piece (piece.id)}
			{@const { width: w, depth: d } = pieceSize(piece)}
			{@const style = `left: ${piece.at.x}%; top: ${piece.at.y}%; width: ${w * unit}px; height: ${d * unit}px; --turn: ${piece.turn}deg; --unit: ${unit}px`}
			{#if pieces}
				<button
					type="button"
					class="piece"
					class:picked={pieces.picked === piece.id}
					class:dragging={pieces.drag?.id === piece.id}
					{style}
					aria-label={label(piece)}
					aria-pressed={pieces.picked === piece.id}
					data-piece={piece.kind}
					onpointerdown={(event) => pieces.dragStart(event, piece)}
					onpointermove={(event) => pieces.dragMove(event)}
					onpointerup={(event) => pieces.dragEnd(event)}
					onpointercancel={() => pieces.dragCancel()}
					onkeydown={(event) => pieces.nudge(event, piece)}
				>
					{@render drawing(piece, w, d)}
				</button>
			{:else}
				<div class="piece" {style} data-piece={piece.kind}>{@render drawing(piece, w, d)}</div>
			{/if}
		{/each}
		{#if targetAt}
			<span
				class="target"
				style:left="{targetAt.x}%"
				style:top="{targetAt.y}%"
				style:--size="{size}px"
				aria-hidden="true"
			></span>
		{/if}
	</div>
{/if}

<style>
	.room-map {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.piece {
		position: absolute;
		display: block;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		translate: -50% -50%;
		rotate: var(--turn);
		touch-action: none;
	}
	.arranging .piece {
		cursor: grab;
		pointer-events: auto;
	}
	.piece.dragging {
		cursor: grabbing;
	}
	.piece:focus-visible,
	.piece.picked {
		outline: 0.15rem dashed var(--accent);
		outline-offset: 0.2rem;
		border-radius: var(--radius-md);
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.frame {
		fill: var(--furniture-fill);
		stroke: var(--furniture-edge);
		stroke-width: 0.25;
	}
	.part {
		fill: var(--furniture-fill);
	}
	.seam {
		stroke: var(--furniture-seam);
		stroke-width: 0.25;
	}
	.frame.table {
		fill: var(--furniture-table-fill);
		stroke: var(--furniture-table-edge);
	}
	.name {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		font-family: var(--font-control);
		font-size: calc(var(--unit) * 2.2);
		line-height: 1;
		letter-spacing: 0.04em;
		color: var(--on-surface-muted);
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.name.on-back {
		bottom: auto;
		height: var(--back);
		padding-inline: calc(var(--unit) * 4);
	}
	/* Upside down, a name turns back round so it still reads. */
	.name.flip {
		rotate: 180deg;
	}
	/* The place a dragged seat would take, as a soft ring the size of a token. */
	.target {
		position: absolute;
		width: var(--size);
		height: var(--size);
		border: 0.15rem dashed var(--accent);
		border-radius: 50%;
		translate: -50% -50%;
	}
</style>
