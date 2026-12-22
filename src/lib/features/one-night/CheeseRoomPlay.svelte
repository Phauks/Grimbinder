<script lang="ts">
	import type {
		CheeseAction,
		CheeseSeatView,
		CheeseTableView
	} from '#lib/core/one-night/cheese-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CheeseEnd from './CheeseEnd.svelte';
	import CheeseResult from './CheeseResult.svelte';
	import CheeseTurn from './CheeseTurn.svelte';
	import RoomTable from './RoomTable.svelte';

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
	const act = (action: CheeseAction) => room.act(action);
	const picks = new SeatPicks();
</script>

<RoomTable {room} {table} testid="cheese-thief" name={t('one-night.cheeseThief')} {picks}>
	{#snippet middle()}
		{#if table.end}<CheeseResult end={table.end} players={table.players} />{/if}
	{/snippet}
	{#snippet turn(mine)}
		<CheeseTurn
			view={mine}
			players={table.players}
			{picks}
			{act}
			doneLabel={t('one-night.doneOwn')}
		/>
	{/snippet}
	{#snippet end(end)}
		<CheeseEnd {end} players={table.players} />
	{/snippet}
</RoomTable>
