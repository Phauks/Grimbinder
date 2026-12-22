<script lang="ts" module>
	import type { ClockView } from '#lib/core/one-night/table-votes.ts';

	/** What both games' tables show every phone. */
	export interface RoomTableView {
		players: string[];
		phase: string;
		ready: number;
		clock?: ClockView;
		voted: boolean[];
		end?: unknown;
	}
</script>

<script
	lang="ts"
	generics="T extends RoomTableView, S extends { seat: number; done: boolean; vote?: number }"
>
	import type { Snippet } from 'svelte';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import type { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { SeatMark } from '#lib/ui/seating/SeatRing.svelte';
	import NightTable from './NightTable.svelte';
	import OwnVoteTurn from './OwnVoteTurn.svelte';
	import { phaseLine } from './table-words.ts';

	/**
	 * A One Night game on each player's own device (One Night, Cheese Thief; Trevor, 2026-12-18:
	 * "Design for multiple options"): everyone takes their night turn at once on their own phone,
	 * then the day clock runs, each votes on their own phone, and the end shows every card. The
	 * room sends this phone its own seat only (core/party); the host's device runs the clock and
	 * starts the next game. The game brings its turn screen and its end.
	 */
	interface Props {
		room: PartyRoom<T, S>;
		table: T;
		testid: string;
		name: string;
		picks: SeatPicks;
		/** Tapping a seat, when the game has more to change with it (One Night's centre cards). */
		onpick?: (seat: number) => void;
		dead?: readonly number[];
		/** The middle of the table outside the day. */
		middle?: Snippet;
		/** This seat's own turn, in the night or the second round. */
		turn: Snippet<[S]>;
		/** Every card shown, once the game is over. */
		end: Snippet<[NonNullable<T['end']>]>;
		/** Any other phase the game has (One Night's dead Hunter). */
		other?: Snippet;
	}

	let {
		room,
		table,
		testid,
		name,
		picks,
		onpick,
		dead,
		middle,
		turn: ownTurn,
		end,
		other
	}: Props = $props();
	const mine = $derived(room.mine);
	const count = $derived(table.players.length);
	const clock = $derived(
		table.clock &&
			(table.clock.running
				? { left: table.clock.left, since: room.received }
				: { left: table.clock.left })
	);

	/** This phone's own seat, and in the day who has voted. */
	const marksOf = (seat: number): SeatMark[] => [
		...(seat === mine?.seat ? [{ text: t('one-night.you') }] : []),
		...(table.phase === 'day' && table.voted[seat]
			? [{ text: t('one-night.voted'), kind: 'done' as const }]
			: [])
	];
</script>

<NightTable
	{testid}
	{name}
	status={phaseLine(table.phase)}
	phase={table.phase}
	players={table.players}
	{picks}
	{onpick}
	own={mine?.seat}
	marks={marksOf}
	{dead}
	{clock}
	onrun={room.hosting ? (run) => room.hostAct({ type: 'clock', run }) : undefined}
	{middle}
>
	{#snippet turn()}
		{#if table.phase === 'night' || table.phase === 'learn'}
			{#if mine && !mine.done}
				{@render ownTurn(mine)}
			{:else}
				{#if !mine}<p class="lead">{t('one-night.watching')}</p>{/if}
				<p class="lead" data-testid="waiting">
					{t('one-night.waiting', { ready: table.ready, count })}
				</p>
			{/if}
		{:else if table.phase === 'day'}
			<p class="lead">{t('one-night.talk')}</p>
			<p class="lead" data-testid="votes-in">
				{t('one-night.votesIn', { count: table.voted.filter(Boolean).length, total: count })}
			</p>
			{#if mine}
				<OwnVoteTurn
					{picks}
					players={table.players}
					seat={mine.seat}
					vote={mine.vote}
					onvote={(seat) => room.act({ type: 'vote', seat })}
				/>
			{/if}
		{:else if table.end}
			{@render end(table.end as NonNullable<T['end']>)}
			{#if room.hosting}
				<div class="actions">
					<Button
						variant="accent"
						icon="add"
						onclick={() => room.newGame()}
						data-testid="play-again">{t('one-night.playAgain')}</Button
					>
				</div>
			{/if}
		{:else}
			{@render other?.()}
		{/if}
	{/snippet}
</NightTable>
