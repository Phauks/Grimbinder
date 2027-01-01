<script lang="ts">
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import type { SeatId } from '#lib/core/model/index.ts';
	import { spendsGhostVote } from '#lib/core/sync/phone-vote.ts';
	import { watchNominationsOpen } from '#lib/features/nomination-vote/open-notice.svelte.ts';
	import { roomClock } from '#lib/features/nomination-clock/room-clock.svelte.ts';
	import RaiseHand from '#lib/features/nomination-vote/RaiseHand.svelte';
	import OnTheBlock from '#lib/features/nomination-vote/OnTheBlock.svelte';
	import VoteOnBoard from '#lib/features/nomination-vote/VoteOnBoard.svelte';
	import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';
	import BoardCentreCall from '#lib/features/voice/BoardCentreCall.svelte';
	import { boardFirst } from '#lib/features/voice/board-first.svelte.ts';
	import type { Character, CharacterId, PlayerName } from '#lib/core/data/index.ts';
	import type { PlayerGrimTown } from './player-grim-town.ts';
	import ChoiceOnBoard from '#lib/features/secret-choice/ChoiceOnBoard.svelte';
	import { choiceKey } from '#lib/features/secret-choice/choice-key.ts';
	import { storytellerName } from '#lib/features/secret-choice/chooser-name.ts';
	import CharacterCard from './CharacterCard.svelte';
	import NightInfo from './NightInfo.svelte';
	import type { NightPick } from './night-pick.svelte.ts';
	import { shownSeat } from '#lib/features/room/followed-view.ts';
	import { characterShowing } from './character-showing.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';
	import type { StatsRoom } from '#lib/ui/seating/stats-room.ts';

	/**
	 * What the middle of the players' grim holds: the vote on a nomination while the
	 * Storyteller has one open, with this player's own hand to raise, what players choose in
	 * secret (ChoiceOnBoard), what the Storyteller gave
	 * this player for their night step (NightInfo), their own character while they may see it
	 * (CharacterCard), or else the call's faces.
	 * Who is on the block is marked on their seat all day. A
	 * Public Town or a spectator only watches the vote.
	 */
	interface Props {
		ring: {
			seats: readonly PublicSeat[];
			points: readonly SeatPoint[];
			size: number;
			stats: StatsRoom;
		};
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
	const block = $derived(town ? town.block : player?.view?.public?.block);
	/** Loaded before a vote opens, so its clock is there at once. */
	const look = $derived(roomClock.of(clock.room, clock.hash));
	/** This phone's own seat, or the one it follows. */
	const mine = $derived(shownSeat(player?.view));

	/** A hand up spends their ghost vote. */
	const ghost = (seatId: SeatId) => spendsGhostVote(ring.seats, seatId, { get: characterOf });

	watchNominationsOpen(() => (display ? undefined : player?.view));

	/** The showing of this player's character: Show characters again, or a new one, is another. */
	const showing = $derived(characterShowing(player?.view));
	/** The showing this player closed. */
	let closed = $state<string>();
	const character = $derived(!!showing && showing !== closed);
	/** Players choosing in secret, until this device's player closes what came of it. */
	const secret = $derived(town ? town.secretChoice : player?.view?.secretChoice);
	let closedChoice = $state<string>();
	const choice = $derived(secret && choiceKey(secret) !== closedChoice ? secret : undefined);
	boardFirst(() => !!vote || !!choice || night || character);

	const seats = $derived(
		ring.seats.map((s) => ({
			seatId: s.seatId,
			name: nameOf(s),
			dead: s.dead,
			notInPlay: s.notInPlay
		}))
	);
</script>

<OnTheBlock
	{block}
	seats={ring.seats}
	points={ring.points}
	size={ring.size}
	stats={ring.stats}
	width={board.width}
/>
{#if vote}
	<VoteOnBoard
		{vote}
		{seats}
		{block}
		points={ring.points}
		size={ring.size}
		{board}
		pair
		clock={look}
		bind:box
	>
		{#snippet controls()}
			{#if player && mine && !vote.outcome}<RaiseHand
					{vote}
					{mine}
					ghost={ghost(mine)}
					readOnly={!!player.view?.following}
					onHand={(up) => player.raiseHand(up)}
				/>{/if}
		{/snippet}
	</VoteOnBoard>
{:else if choice}
	<ChoiceOnBoard
		{choice}
		nameOf={(chooser) =>
			(seats.find((s) => s.seatId === chooser)?.name as PlayerName) ?? storytellerName()}
		{seats}
		onPick={player && !player.view?.following ? (pick) => player.chooseSecret(pick) : undefined}
		onClose={display || !choice.outcome ? undefined : () => (closedChoice = choiceKey(choice))}
		points={ring.points}
		size={ring.size}
		{board}
		bind:box
	/>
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
