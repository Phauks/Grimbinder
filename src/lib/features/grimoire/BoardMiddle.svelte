<script lang="ts">
	import type { Game } from '#lib/core/model/index.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
	import type { NominationCount } from '#lib/features/nomination-vote/nomination-count.svelte.ts';
	import VoteOnBoard from '#lib/features/nomination-vote/VoteOnBoard.svelte';
	import BoardCentreCall from '#lib/features/voice/BoardCentreCall.svelte';
	import { boardFirst } from '#lib/features/voice/board-first.svelte.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';

	/**
	 * What the middle of the Storyteller's board holds, as the players' grim does
	 * (PlayerGrimMiddle): the open vote on a nomination, whose clock runs the count when it is
	 * tapped (Trevor's pick, 2026-12-22: F), on the clock picked in Theme > Board, or else the call's faces.
	 */
	interface Props {
		game: Game;
		votes: NominationCount;
		points: readonly SeatPoint[];
		size: number;
		board: { width: number; height: number };
	}

	let { game, votes, points, size, board }: Props = $props();
	/** Read before a vote opens, so its clock is there at once. */
	const clock = $derived(nominationClocks.active);
	boardFirst(() => !!votes.vote);
	const seats = $derived(
		votes.seats.map((s) => ({
			seatId: s.seatId,
			name: seatName(game, s.seatId)
		}))
	);
</script>

{#if votes.vote}<VoteOnBoard
		vote={votes.vote}
		{seats}
		{points}
		{size}
		{board}
		press={votes.step}
		onCancel={() => votes.close()}
		{clock}
	/>{:else}<BoardCentreCall {points} {size} {board} />{/if}
