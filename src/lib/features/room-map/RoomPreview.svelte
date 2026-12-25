<script lang="ts">
	import { spotGroups } from '#lib/ui/seating/room-map.ts';
	import { PICTURE_BOARD } from '#lib/ui/seating/room-templates.ts';
	import { drawnLayout, seatPoints, type SeatLayout } from '#lib/ui/seating/seat-layout.ts';

	/**
	 * A room drawn small: on its card on the Rooms page, in the pane's Session and on New game
	 * (Trevor, 2026-12-23: "room map needs better showcasing"). Blockers are in the board's faint
	 * colours, seats that share a name (a couch) on one backing, and every seat a numbered disc
	 * where the board draws it, those with no spot round the ring. A spot past the seats at the
	 * table is an empty ring. Drawn on a board of the usual shape (16 by 10), in map units (a
	 * hundredth of the shorter side), so it matches the board.
	 */
	interface Props {
		layout: SeatLayout;
		/** The seats at the table, in seating order. */
		seating: readonly string[];
	}
	let { layout, seating }: Props = $props();

	const { width: W, height: H } = PICTURE_BOARD;
	const x = (pct: number) => (pct / 100) * W;
	const y = (pct: number) => (pct / 100) * H;
	const drawn = $derived(drawnLayout(layout, seating, PICTURE_BOARD));
	const map = $derived(drawn.map);
	const seats = $derived(seatPoints(seating, drawn, { width: W, height: H }));
	const groups = $derived(spotGroups(map));
</script>

<svg class="preview" viewBox="0 0 {W} {H}" aria-hidden="true" data-testid="room-preview">
	{#each groups as group (group.name)}
		<polyline
			class="group"
			points={[...group.spots, group.spots[0]]
				.slice(0, group.spots.length > 1 ? group.spots.length : 2)
				.map((s) => `${x(s.at.x)},${y(s.at.y)}`)
				.join(' ')}
		/>
	{/each}
	{#each map.blockers as b (b.id)}
		<g transform="translate({x(b.at.x)} {y(b.at.y)}) rotate({b.turn})">
			{#if b.shape === 'round'}
				<ellipse class="blocker" rx={b.width / 2} ry={b.depth / 2} />
			{:else if b.shape === 'drawn' && b.corners}
				<polygon class="blocker" points={b.corners.map((c) => `${c.x},${c.y}`).join(' ')} />
			{:else}
				<rect
					class="blocker"
					x={-b.width / 2}
					y={-b.depth / 2}
					width={b.width}
					height={b.depth}
					rx={Math.min(2, b.width / 4, b.depth / 4)}
				/>
			{/if}
		</g>
		{#if b.name}<text class="name" x={x(b.at.x)} y={y(b.at.y)}>{b.name}</text>{/if}
	{/each}
	{#each map.spots.filter((s) => s.seat > seating.length) as s (s.id)}
		<circle class="empty" cx={x(s.at.x)} cy={y(s.at.y)} r="5.5" />
		<text class="number spare" x={x(s.at.x)} y={y(s.at.y)}>{s.seat}</text>
	{/each}
	{#each seats as at, i (seating[i])}
		<circle class="seat" cx={x(at.x)} cy={y(at.y)} r="6" />
		<text class="number" x={x(at.x)} y={y(at.y)}>{i + 1}</text>
	{/each}
</svg>

<style>
	.preview {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 10;
		border-radius: var(--radius-md);
		background: var(--blocker-fill);
	}
	/* Units here are the drawing's own, a hundredth of the board's shorter side. */
	.group {
		fill: none;
		stroke: var(--blocker-edge);
		stroke-width: 18;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.blocker {
		fill: var(--blocker-fill);
		stroke: var(--blocker-edge);
		stroke-width: 0.8;
	}
	.seat {
		fill: var(--on-surface);
	}
	.empty {
		fill: none;
		stroke: var(--on-surface-muted);
		stroke-width: 0.8;
	}
	.number,
	.name {
		font-family: var(--font-control);
		font-size: 0.4rem;
		text-anchor: middle;
		dominant-baseline: central;
	}
	.number {
		font-weight: 600;
		fill: var(--surface);
	}
	.spare {
		fill: var(--on-surface-muted);
	}
	.name {
		font-size: 0.32rem;
		fill: var(--on-surface);
	}
</style>
