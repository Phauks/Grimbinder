<script lang="ts">
	import type { RoomMap } from '#lib/ui/seating/room-map.ts';

	/**
	 * A room's map drawn small, for its card on the Rooms page: blockers in the board's faint
	 * colours, and each seat spot as a numbered dot. Drawn on a board of the usual shape
	 * (16 by 10), in map units (a hundredth of the shorter side), so it matches the board.
	 */
	let { map }: { map: RoomMap } = $props();

	const W = 160;
	const H = 100;
	const x = (pct: number) => (pct / 100) * W;
	const y = (pct: number) => (pct / 100) * H;
</script>

<svg class="preview" viewBox="0 0 {W} {H}" aria-hidden="true">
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
	{/each}
	{#each map.spots as s (s.id)}
		<circle class="spot" cx={x(s.at.x)} cy={y(s.at.y)} r="5" />
		<text class="seat" x={x(s.at.x)} y={y(s.at.y)}>{s.seat}</text>
	{/each}
</svg>

<style>
	.preview {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 10;
		border: 0.1rem dashed var(--border);
		border-radius: var(--radius-md);
	}
	.blocker {
		fill: var(--blocker-fill);
		stroke: var(--blocker-edge);
		stroke-width: 0.8;
	}
	.spot {
		fill: var(--surface);
		stroke: var(--accent);
		stroke-width: 0.8;
	}
	.seat {
		font-size: 0.4rem;
		text-anchor: middle;
		dominant-baseline: central;
		fill: currentColor;
	}
</style>
