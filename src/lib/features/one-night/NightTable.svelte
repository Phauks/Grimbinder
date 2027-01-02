<script lang="ts">
	import type { GameFeatures } from '#lib/core/data/ruleset/features.ts';
	import type { Snippet } from 'svelte';
	import type { RoundClock } from '#lib/core/word-games/table.ts';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import TableGameScreen from '#lib/features/table-game/TableGameScreen.svelte';
	import TableClock from '#lib/features/word-games/TableClock.svelte';
	import type { SeatMark } from '#lib/ui/seating/SeatRing.svelte';

	/**
	 * Before Sunup's and The Pie Thief's table, on one phone passed round and on each player's own
	 * device alike, on the one game screen (TableGameScreen): the players in a ring, the day clock
	 * or the game's own middle, and the turn. Whatever the turn asks for is a tap on a seat
	 * (`picks`).
	 */
	interface Props {
		testid: string;
		name: string;
		features: GameFeatures;
		status: string;
		phase: string;
		players: readonly string[];
		picks: SeatPicks;
		/** Tapping a seat; `picks` itself unless the game has more to change with it. */
		onpick?: (seat: number) => void;
		/** Whose turn it is on one phone. */
		acting?: number;
		/** This phone's own seat, on each player's own device. */
		own?: number;
		marks?: (seat: number) => SeatMark[];
		dead?: readonly number[];
		/** The day's clock, in the middle while the table talks. */
		clock?: RoundClock;
		/** Starts and pauses the clock, for whoever runs the table. */
		onrun?: (run: boolean) => void;
		/** The middle of the table whenever the clock isn't there. */
		middle?: Snippet;
		turn: Snippet;
	}

	let {
		testid,
		name,
		features,
		status,
		phase,
		players,
		picks,
		onpick = (seat) => picks.toggle(seat),
		acting,
		own,
		marks,
		dead = [],
		clock,
		onrun,
		middle,
		turn
	}: Props = $props();
</script>

<TableGameScreen
	{testid}
	{name}
	{features}
	{status}
	{phase}
	night={phase === 'night'}
	seats={players.map((player, seat) => ({
		name: player,
		acting: seat === acting,
		own: seat === own,
		dead: dead.includes(seat),
		marks: marks?.(seat),
		...picks.seat(seat)
	}))}
	onseat={picks.offered.length ? onpick : undefined}
	{turn}
>
	{#snippet centre()}
		{#if phase === 'day' && clock}
			<TableClock {clock} ontimeup={() => onrun?.(false)} {onrun} testid="day-clock" />
		{:else}
			{@render middle?.()}
		{/if}
	{/snippet}
</TableGameScreen>
