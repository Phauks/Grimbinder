<script lang="ts">
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { roomClock } from '#lib/features/nomination-clock/room-clock.svelte.ts';
	import RaiseHand from '#lib/features/nomination-vote/RaiseHand.svelte';
	import VoteOnBoard from '#lib/features/nomination-vote/VoteOnBoard.svelte';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import BoardCentreCall from '#lib/features/voice/BoardCentreCall.svelte';
	import { boardFirst } from '#lib/features/voice/board-first.svelte.ts';
	import type { Character, CharacterId } from '#lib/core/data/index.ts';
	import type { PlayerGrimTown } from './player-grim-town.ts';
	import CharacterCard from './CharacterCard.svelte';
	import NightInfo from './NightInfo.svelte';
	import type { NightPick } from './night-pick.svelte.ts';
	import { characterShowing } from './character-showing.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';

	/**
	 * What the middle of the players' grim holds: the vote on a nomination while the
	 * Storyteller has one open, with this player's own hand to raise, what the Storyteller gave
	 * this player for their night step (NightInfo), their own character while they may see it
	 * (CharacterCard), or else the call's faces. A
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
		/** The players tapped for a night step's question. */
		pick: NightPick;
		characterOf: (id: CharacterId | undefined) => Character | undefined;
		/** The nomination clock the Storyteller's board shows, and the room it loads from. */
		clock: { room?: string; hash?: string };
		/** Where the vote or night card is on the town in px while one is open, for the reminders to keep off. */
		box?: { x: number; y: number; w: number; h: number };
	}

	let {
		ring,
		board,
		nameOf,
		display,
		town,
		player,
		pick,
		characterOf,
		clock,
		box = $bindable()
	}: Props = $props();

	const vote = $derived(town ? town.vote : player?.view?.nominationVote);
	const night = $derived(!!player?.view?.nightInfo && player.view.nightInfo.kind !== 'grimoire');
	/** Loaded before a vote opens, so its clock is there at once. */
	const look = $derived(roomClock.of(clock.room, clock.hash));
	/** This phone's own seat. */
	const mine = $derived(player?.view?.me.seatId);

	/** The showing of this player's character: Show characters again, or a new one, is another. */
	const showing = $derived(characterShowing(player?.view));
	/** The showing this player closed. */
	let closed = $state<string>();
	const character = $derived(!!showing && showing !== closed);
	boardFirst(() => !!vote || night || character);

	const seats = $derived(ring.seats.map((s) => ({ seatId: s.seatId, name: nameOf(s) })));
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
{:else if player && night}
	<NightInfo
		{player}
		{pick}
		seats={ring.seats}
		points={ring.points}
		{board}
		{nameOf}
		{characterOf}
		bind:box
	/>
{:else if player && character}
	<CharacterCard
		{player}
		points={ring.points}
		{board}
		{characterOf}
		onClose={() => (closed = showing)}
		bind:box
	/>
{:else if !display}<BoardCentreCall points={ring.points} size={ring.size} {board} />{/if}
