<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import type { ShownVote } from '#lib/features/nomination-vote/vote-clock.ts';
	import VoteOnBoard from '#lib/features/nomination-vote/VoteOnBoard.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import { DEFAULT_SEAT_LAYOUT, seatPoints } from '#lib/ui/seating/seat-layout.ts';
	import type { ClockLook } from './clock-look.ts';

	/**
	 * A nomination clock at work: the board's own vote over a small ring of seats, on the
	 * clock's Workshop and Library pages and beside its maker. A tap counts the next player, so
	 * the hand can be seen moving.
	 */
	let { clock }: { clock: ClockLook } = $props();

	const COUNT = 8;
	const ids = Array.from({ length: COUNT }, (_, i) => `preview-${i}` as SeatId);
	const seats = ids.map((seatId, i) => ({ seatId, name: String(i + 1) }));
	/** The count goes round from the seat after the nominated player's, who is last. */
	const order = [...ids.slice(-1), ...ids.slice(0, -1)];
	const hands = [ids[7], ids[1], ids[2], ids[4]];

	let width = $state(0);
	let height = $state(0);
	let counted = $state(5);
	const size = $derived(Math.min(width, height) * 0.145);
	/** Drawn in a little from the board's edge, so no seat is cut off. */
	const points = $derived(
		seatPoints(ids, DEFAULT_SEAT_LAYOUT, { width: width || 1, height: height || 1 }).map((p) => ({
			x: 50 + (p.x - 50) * 0.88,
			y: 50 + (p.y - 50) * 0.92
		}))
	);
	const vote = $derived<ShownVote>({
		nominator: ids[1],
		nominee: ids[6],
		order,
		counted,
		hands,
		needed: 4,
		counting: 'sequence'
	});
</script>

<div class="room">
	<div
		class="table"
		bind:clientWidth={width}
		bind:clientHeight={height}
		data-testid="clock-preview"
	>
		{#each seats as seat, i (seat.seatId)}
			<span class="seat" style:left="{points[i].x}%" style:top="{points[i].y}%"
				><SeatDisc {size} name="" number={i + 1} growIn={false} /></span
			>
		{/each}
		{#if width}<VoteOnBoard
				{vote}
				{seats}
				{points}
				{size}
				board={{ width, height }}
				{clock}
				press={{
					icon: 'timerStart',
					label: t('nomination-clock.next'),
					act: () => (counted = (counted + 1) % (COUNT + 1))
				}}
			/>{/if}
	</div>
</div>

<style>
	.room {
		container-type: inline-size;
		inline-size: 100%;
	}
	.table {
		position: relative;
		inline-size: 100%;
		max-inline-size: 30rem;
		margin-inline: auto;
		aspect-ratio: 1.15;
		border-radius: var(--radius-lg);
		background: var(--surface-texture);
		overflow: hidden;
	}
	/* Beside the maker's settings on a tablet: taller, so there is hand to see between clock and seat. */
	@container (max-width: 19rem) {
		.table {
			aspect-ratio: 0.72;
		}
	}
	.seat {
		position: absolute;
		translate: -50% -50%;
	}
</style>
