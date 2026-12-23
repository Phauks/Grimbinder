<script lang="ts">
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { roomClock } from '#lib/features/nomination-clock/room-clock.svelte.ts';
	import RaiseHand from '#lib/features/nomination-vote/RaiseHand.svelte';
	import VoteOnBoard from '#lib/features/nomination-vote/VoteOnBoard.svelte';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import BoardCentreCall from '#lib/features/voice/BoardCentreCall.svelte';
	import type { PlayerGrimTown } from './player-grim-town.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';

	/**
	 * What the middle of the players' grim holds: the vote on a nomination while the
	 * Storyteller has one open, with this player's own hand to raise, or else the call's faces. A
	 * Public Town or a spectator only watches the vote.
	 */
	interface Props {
		ring: { seats: readonly PublicSeat[]; points: readonly SeatPoint[]; size: number };
		board: { width: number; height: number };
		nameOf: (seat: PublicSeat) => string;
		display: boolean;
		/** The town the Storyteller's board or Public Town gave the grim; a phone reads its room. */
		town: PlayerGrimTown | undefined;
		player: RoomPlayer | undefined;
		/** The nomination clock the Storyteller's board shows, and the room it loads from. */
		clock: { room?: string; hash?: string };
		/** Where the vote is on the town in px while one is open, for the reminders to keep off. */
		box?: { x: number; y: number; w: number; h: number };
	}

	let { ring, board, nameOf, display, town, player, clock, box = $bindable() }: Props = $props();

	const vote = $derived(town ? town.vote : player?.view?.nominationVote);
	/** Loaded before a vote opens, so its clock is there at once. */
	const look = $derived(roomClock.of(clock.room, clock.hash));
	/** This phone's own seat. */
	const mine = $derived(player?.view?.me.seatId);

	const seats = $derived(
		ring.seats.map((s) => ({ seatId: s.seatId, name: nameOf(s), votes: s.votes }))
	);
</script>

{#if vote}
	<VoteOnBoard
		{vote}
		{seats}
		points={ring.points}
		size={ring.size}
		{board}
		pair
		clock={look}
		bind:box
	>
		{#snippet controls()}
			{#if player && mine}<RaiseHand {vote} {mine} onHand={(up) => player.raiseHand(up)} />{/if}
		{/snippet}
	</VoteOnBoard>
{:else if !display}<BoardCentreCall />{/if}
