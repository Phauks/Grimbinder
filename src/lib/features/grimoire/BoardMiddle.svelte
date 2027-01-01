<script lang="ts">
	import type { Game, SeatId } from '#lib/core/model/index.ts';
	import { nominationLog, onTheBlock } from '#lib/core/rules/day/nomination-log.ts';
	import { seatName } from '#lib/features/game/seat-label.ts';
	import { nominationClocks } from '#lib/features/nomination-clock/nomination-clocks.svelte.ts';
	import type { NominationCount } from '#lib/features/nomination-vote/nomination-count.svelte.ts';
	import HostChoice from '#lib/features/secret-choice/HostChoice.svelte';
	import { secretChoices } from '#lib/features/secret-choice/secret-choices.svelte.ts';
	import OnTheBlock from '#lib/features/nomination-vote/OnTheBlock.svelte';
	import VoteOnBoard from '#lib/features/nomination-vote/VoteOnBoard.svelte';
	import OpenedSeats from '#lib/features/room/storytellers/OpenedSeats.svelte';
	import BoardCentreCall from '#lib/features/voice/BoardCentreCall.svelte';
	import { boardFirst } from '#lib/features/voice/board-first.svelte.ts';
	import type { BoardSizing } from './board-sizing.svelte.ts';
	import type { PhaseFlow } from './phase-flow.svelte.ts';
	import type { SeatPoint } from '#lib/ui/seating/seat-layout.ts';

	/**
	 * What the middle of the Storyteller's board holds, as the players' grim does
	 * (PlayerGrimMiddle): the open vote on a nomination, whose clock runs the count when it is
	 * tapped (Trevor's pick, 2026-12-22: F), on the clock picked in Theme > Board, what players
	 * choose in secret (HostChoice), or else the call's faces.
	 * Who is on the block today is marked on their seat, with a vote open or not.
	 */
	interface Props {
		game: Game;
		votes: NominationCount;
		points: readonly SeatPoint[];
		/** The seat whose sheet is open, which the other Storytellers see ringed. */
		opened: SeatId | undefined;
		sizing: Pick<BoardSizing, 'size' | 'board' | 'stats' | 'middle'>;
		flow: Pick<PhaseFlow, 'settleChoice'>;
	}

	let { game, votes, points, opened, sizing, flow }: Props = $props();
	const { size, board, stats } = $derived(sizing);
	/** Read before a vote opens, so its clock is there at once. */
	const clock = $derived(nominationClocks.active);
	const choice = $derived(secretChoices.of(game));
	boardFirst(() => !!votes.vote || !!choice);
	const seats = $derived(
		votes.seats.map((s) => ({
			seatId: s.seatId,
			name: seatName(game, s.seatId),
			dead: s.dead,
			notInPlay: s.notInPlay
		}))
	);
	const block = $derived.by(() => {
		const led = votes.day ? onTheBlock(nominationLog(game.today)) : undefined;
		return led?.nominee && led.votes ? { seatId: led.nominee, votes: led.votes.count } : undefined;
	});
</script>

<OnTheBlock
	{block}
	seats={game.seating.map((seatId) => ({ seatId }))}
	{points}
	{size}
	{stats}
	width={board.width}
/>

<OpenedSeats {game} {points} {size} {opened} />

{#if votes.vote}<VoteOnBoard
		vote={votes.vote}
		{seats}
		{block}
		{points}
		{size}
		{board}
		press={votes.step}
		onCancel={votes.open ? () => votes.close() : undefined}
		{clock}
	/>{:else if choice}<HostChoice
		{game}
		{choice}
		{points}
		{size}
		{board}
		bind:box={() => sizing.middle, (box) => (sizing.middle = box)}
		onSettle={(stakes, saved) => flow.settleChoice(stakes, saved)}
	/>{:else}<BoardCentreCall {points} {size} {board} />{/if}
