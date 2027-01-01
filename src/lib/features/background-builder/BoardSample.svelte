<script lang="ts">
	import type { Layer } from '#lib/core/backgrounds/layers.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import LayeredPreview from '#lib/features/board/LayeredPreview.svelte';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import { DEFAULT_SEAT_LAYOUT, seatPoints } from '#lib/ui/seating/seat-layout.ts';

	/** The background as it looks on a board, with a ring of seats over it when asked. */
	let { layers, seats, night }: { layers: readonly Layer[]; seats: boolean; night?: boolean } =
		$props();

	const ids = Array.from({ length: 10 }, (_, i) => `sample-${i}` as SeatId);
	let width = $state(0);
	let height = $state(0);
	const size = $derived(Math.min(width, height) * 0.13);
	const points = $derived(
		seatPoints(ids, DEFAULT_SEAT_LAYOUT, { width: width || 1, height: height || 1 })
	);
</script>

<div
	class="sample"
	bind:clientWidth={width}
	bind:clientHeight={height}
	data-testid="background-sample"
>
	<LayeredPreview own {layers} {night} />
	{#if seats && width}
		{#each ids as id, i (id)}
			<span
				class="seat"
				style:left="{50 + (points[i].x - 50) * 0.88}%"
				style:top="{50 + (points[i].y - 50) * 0.9}%"
				><SeatDisc {size} name="" number={i + 1} growIn={false} /></span
			>
		{/each}
	{/if}
</div>

<style>
	.sample {
		position: relative;
		height: 100%;
		overflow: hidden;
		isolation: isolate;
	}
	.seat {
		position: absolute;
		translate: -50% -50%;
	}
</style>
