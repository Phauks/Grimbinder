<script lang="ts">
	import type {
		OneNightAction,
		OneNightSeatView,
		OneNightTableView
	} from '#lib/core/one-night/one-night-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import WordGameScreen from '#lib/features/word-games/WordGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import DayClock from './DayClock.svelte';
	import OneNightEnd from './OneNightEnd.svelte';
	import OneNightTurn from './OneNightTurn.svelte';
	import SeatVote from './SeatVote.svelte';

	/**
	 * One Night on each player's own device (Trevor, 2026-12-18: "Design for multiple options").
	 * Everyone takes their night turn at once on their own phone, so no one waits on a narrator
	 * and the table can't see who is acting: the room makes the swaps in wake order once all are
	 * done. Then the day clock runs, each votes on their own phone, and every card is shown. The
	 * room sends this phone its own seat only (core/party); the host's device runs the clock and
	 * starts the next game.
	 */
	interface Props {
		room: PartyRoom<OneNightTableView, OneNightSeatView>;
		table: OneNightTableView;
	}

	let { room, table }: Props = $props();
	const mine = $derived(room.mine);
	const act = (action: OneNightAction) => room.act(action);
	const count = $derived(table.players.length);
	const clock = $derived(
		table.clock &&
			(table.clock.running
				? { left: table.clock.left, since: room.received }
				: { left: table.clock.left })
	);
	const pills = $derived(
		table.phase === 'night'
			? [t('one-night.night')]
			: table.phase === 'learn'
				? [t('one-night.secondRound')]
				: table.phase === 'done'
					? [t('one-night.gameOver')]
					: [t('one-night.day')]
	);
</script>

<WordGameScreen testid="one-night" phase={table.phase} {pills}>
	{#if mine}<p class="who"><PlayerBadge name={table.players[mine.seat]} /></p>{/if}
	{#if table.phase === 'night' || table.phase === 'learn'}
		{#if mine && !mine.done}
			<OneNightTurn
				view={mine}
				players={table.players}
				centre={table.centre}
				{act}
				doneLabel={t('one-night.doneOwn')}
			/>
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
				onvote={(seat) => act({ type: 'vote', seat })}
			/>
		{/if}
		<p class="lead" data-testid="votes-in">
			{t('one-night.votesIn', { count: table.voted.filter(Boolean).length, total: count })}
		</p>
	{:else if table.phase === 'hunter'}
		{#if mine?.shoot}
			<OneNightTurn
				view={mine}
				players={table.players}
				centre={table.centre}
				{act}
				doneLabel={t('one-night.doneOwn')}
			/>
		{:else if table.hunter !== undefined}
			<p class="lead">
				{t('one-night.hunterChoosing', { name: table.players[table.hunter] })}
			</p>
		{/if}
	{:else if table.end}
		<OneNightEnd end={table.end} players={table.players} />
		{#if room.hosting}
			<div class="actions">
				<Button variant="accent" icon="add" onclick={() => room.newGame()} data-testid="play-again"
					>{t('one-night.playAgain')}</Button
				>
			</div>
		{/if}
	{/if}
</WordGameScreen>
