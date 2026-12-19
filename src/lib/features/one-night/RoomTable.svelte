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
	import WordGameScreen from '#lib/features/word-games/WordGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import DayClock from './DayClock.svelte';
	import SeatVote from './SeatVote.svelte';
	import { phasePills } from './table-words.ts';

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
		/** This seat's own turn, in the night or the second round. */
		turn: Snippet<[S]>;
		/** Every card shown, once the game is over. */
		end: Snippet<[NonNullable<T['end']>]>;
		/** Any other phase the game has (One Night's dead Hunter). */
		other?: Snippet;
	}

	let { room, table, testid, turn, end, other }: Props = $props();
	const mine = $derived(room.mine);
	const count = $derived(table.players.length);
	const clock = $derived(
		table.clock &&
			(table.clock.running
				? { left: table.clock.left, since: room.received }
				: { left: table.clock.left })
	);
</script>

<WordGameScreen {testid} phase={table.phase} pills={phasePills(table.phase)}>
	{#if mine}<p class="who"><PlayerBadge name={table.players[mine.seat]} /></p>{/if}
	{#if table.phase === 'night' || table.phase === 'learn'}
		{#if mine && !mine.done}
			{@render turn(mine)}
		{:else}
			{#if !mine}<p class="lead">{t('one-night.watching')}</p>{/if}
			<p class="lead" data-testid="waiting">
				{t('one-night.waiting', { ready: table.ready, count })}
			</p>
		{/if}
	{:else if table.phase === 'day'}
		{#if clock}
			<DayClock
				{clock}
				onrun={room.hosting ? (run) => room.hostAct({ type: 'clock', run }) : undefined}
			/>
		{/if}
		<p class="lead">{t('one-night.talk')}</p>
		{#if mine}
			<SeatVote
				players={table.players}
				seat={mine.seat}
				vote={mine.vote}
				onvote={(seat) => room.act({ type: 'vote', seat })}
			/>
		{/if}
		<p class="lead" data-testid="votes-in">
			{t('one-night.votesIn', { count: table.voted.filter(Boolean).length, total: count })}
		</p>
	{:else if table.end}
		{@render end(table.end as NonNullable<T['end']>)}
		{#if room.hosting}
			<div class="actions">
				<Button variant="accent" icon="add" onclick={() => room.newGame()} data-testid="play-again"
					>{t('one-night.playAgain')}</Button
				>
			</div>
		{/if}
	{:else}
		{@render other?.()}
	{/if}
</WordGameScreen>
