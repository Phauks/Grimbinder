<script lang="ts">
	import type { CardAction, CardSeatView, CardTableView } from '#lib/core/one-night/cards-party.ts';
	import type { NightRules } from '#lib/core/one-night/rules.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CentreCards from './CentreCards.svelte';
	import OneNightResult from './OneNightResult.svelte';
	import OneNightEnd from './OneNightEnd.svelte';
	import OneNightTurn from './OneNightTurn.svelte';
	import RoomTable from './RoomTable.svelte';

	/**
	 * Before Sunup on each player's own device (Trevor, 2026-12-18: "Design for multiple options").
	 * Everyone takes their night turn at once on their own phone, so no one waits on a narrator
	 * and the table can't see who is acting: the room makes the swaps in wake order once all are
	 * done. Then the day clock runs, each votes on their own phone, and every card is shown. The room sends this phone its own seat only
	 * (core/party); the host's device runs the clock and starts the next game.
	 */
	interface Props {
		rules: NightRules;
		room: PartyRoom<CardTableView, CardSeatView>;
		table: CardTableView;
	}

	let { rules, room, table }: Props = $props();
	const act = (action: CardAction) => room.act(action);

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

{#snippet turn(view: CardSeatView)}
	<OneNightTurn
		{rules}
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
	{rules}
	{room}
	{table}
	testid={rules.id}
	{picks}
	onpick={pickSeat}
	dead={table.end?.dead}
	{turn}
>
	{#snippet middle()}
		{#if table.end}
			<OneNightResult {rules} end={table.end} players={table.players} />
		{:else if table.phase === 'night' || table.phase === 'learn'}
			<CentreCards places={table.centre} picks={cards} onpick={pickCard} />
		{/if}
	{/snippet}
	{#snippet end(end)}
		<OneNightEnd {rules} {end} players={table.players} />
	{/snippet}
</RoomTable>
