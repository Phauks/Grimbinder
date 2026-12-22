<script lang="ts">
	import type {
		OneNightAction,
		OneNightSeatView,
		OneNightTableView
	} from '#lib/core/one-night/one-night-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CentreCards from './CentreCards.svelte';
	import OneNightResult from './OneNightResult.svelte';
	import OneNightEnd from './OneNightEnd.svelte';
	import OneNightTurn from './OneNightTurn.svelte';
	import RoomTable from './RoomTable.svelte';

	/**
	 * One Night on each player's own device (Trevor, 2026-12-18: "Design for multiple options").
	 * Everyone takes their night turn at once on their own phone, so no one waits on a narrator
	 * and the table can't see who is acting: the room makes the swaps in wake order once all are
	 * done. Then the day clock runs, each votes on their own phone, a dead Hunter takes someone
	 * with them, and every card is shown. The room sends this phone its own seat only
	 * (core/party); the host's device runs the clock and starts the next game.
	 */
	interface Props {
		room: PartyRoom<OneNightTableView, OneNightSeatView>;
		table: OneNightTableView;
	}

	let { room, table }: Props = $props();
	const mine = $derived(room.mine);
	const act = (action: OneNightAction) => room.act(action);

	const picks = new SeatPicks();
	const cards = new SeatPicks();
	/** The Seer looks at a player or at the centre, so a tap on one undoes the other. */
	function pickSeat(at: number) {
		cards.chosen = [];
		picks.toggle(at);
	}
	function pickCard(at: number) {
		picks.chosen = [];
		cards.toggle(at);
	}
</script>

{#snippet turn(view: OneNightSeatView)}
	<OneNightTurn
		{view}
		players={table.players}
		centre={table.centre}
		seats={picks}
		middle={cards}
		{act}
		doneLabel={t('one-night.doneOwn')}
	/>
{/snippet}

<RoomTable
	{room}
	{table}
	testid="one-night"
	name={t('one-night.oneNight')}
	{picks}
	onpick={pickSeat}
	dead={table.end?.dead}
	{turn}
>
	{#snippet middle()}
		{#if table.end}
			<OneNightResult end={table.end} players={table.players} />
		{:else if table.phase === 'night' || table.phase === 'learn'}
			<CentreCards places={table.centre} picks={cards} onpick={pickCard} />
		{/if}
	{/snippet}
	{#snippet end(end)}
		<OneNightEnd {end} players={table.players} />
	{/snippet}
	{#snippet other()}
		{#if table.phase === 'hunter'}
			{#if mine?.shoot}
				{@render turn(mine)}
			{:else if table.hunter !== undefined}
				<p class="lead">
					{t('one-night.hunterChoosing', { name: table.players[table.hunter] })}
				</p>
			{/if}
		{/if}
	{/snippet}
</RoomTable>
