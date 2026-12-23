<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import { countedHands } from '#lib/core/sync/room-nomination-vote.ts';
	import type { ShownVote } from '#lib/features/nomination-vote/vote-clock.ts';
	import VoteOnBoard from '#lib/features/nomination-vote/VoteOnBoard.svelte';
	import { PackPlayer } from '#lib/features/sound/pack-player.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SeatDisc from '#lib/ui/seating/SeatDisc.svelte';
	import { DEFAULT_SEAT_LAYOUT, seatPoints } from '#lib/ui/seating/seat-layout.ts';
	import type { ClockLook } from './clock-look.ts';

	/**
	 * A nomination clock at work: the board's own vote over a small ring of seats, on the
	 * clock's Workshop and Library pages and beside its maker. A tap counts the next player, so
	 * the hand can be seen moving, and plays the clock's sound for that vote here.
	 */
	interface Props {
		clock: ClockLook;
		/** How many players the count has passed. */
		counted?: number;
	}

	let { clock, counted = $bindable(5) }: Props = $props();

	const COUNT = 8;
	const NEEDED = 4;
	const ids = Array.from({ length: COUNT }, (_, i) => `preview-${i}` as SeatId);
	const seats = ids.map((seatId, i) => ({ seatId, name: String(i + 1) }));
	/** The count goes round from the seat after the nominated player's, who is last. */
	const order = [...ids.slice(-1), ...ids.slice(0, -1)];
	const hands = [ids[7], ids[1], ids[2], ids[4]];

	let width = $state(0);
	let height = $state(0);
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
		needed: NEEDED,
		counting: 'sequence'
	});

	const player = new PackPlayer();
	$effect(() => () => player.stop());

	function next() {
		const had = countedHands(vote).length;
		counted = (counted + 1) % (COUNT + 1);
		const now = countedHands(vote).length;
		const sound = now === NEEDED && clock.sounds?.enough ? 'enough' : 'vote';
		const audio = clock.sounds?.[sound];
		player.stop();
		if (now > had && audio) player.hear({ id: sound, name: sound, audio });
	}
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
				pair
				press={{
					icon: 'timerStart',
					label: t('nomination-clock.next'),
					act: next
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
