<script lang="ts">
	import type {
		CheeseAction,
		CheeseSeatView,
		CheeseTableView
	} from '#lib/core/one-night/cheese-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import WordGameScreen from '#lib/features/word-games/WordGameScreen.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import CheeseEnd from './CheeseEnd.svelte';
	import CheeseTurn from './CheeseTurn.svelte';
	import DayClock from './DayClock.svelte';
	import SeatVote from './SeatVote.svelte';

	/**
	 * Cheese Thief on each player's own device (Trevor, 2026-12-18: "Design for multiple
	 * options"), as One Night's (OneNightRoomPlay): everyone takes their night turn at once, the
	 * day clock runs, each votes on their own phone, and every role and die is shown. The room
	 * sends this phone its own seat only (core/party).
	 */
	interface Props {
		room: PartyRoom<CheeseTableView, CheeseSeatView>;
		table: CheeseTableView;
	}

	let { room, table }: Props = $props();
	const mine = $derived(room.mine);
	const act = (action: CheeseAction) => room.act(action);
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

<WordGameScreen testid="cheese-thief" phase={table.phase} {pills}>
	{#if mine}<p class="who"><PlayerBadge name={table.players[mine.seat]} /></p>{/if}
	{#if table.phase === 'night' || table.phase === 'learn'}
		{#if mine && !mine.done}
			<CheeseTurn view={mine} players={table.players} {act} doneLabel={t('one-night.doneOwn')} />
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
	{:else if table.end}
		<CheeseEnd end={table.end} players={table.players} />
		{#if room.hosting}
			<div class="actions">
				<Button variant="accent" icon="add" onclick={() => room.newGame()} data-testid="play-again"
					>{t('one-night.playAgain')}</Button
				>
			</div>
		{/if}
	{/if}
</WordGameScreen>
