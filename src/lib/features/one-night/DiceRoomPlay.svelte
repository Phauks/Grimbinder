<script lang="ts">
	import type { DiceAction, DiceSeatView, DiceTableView } from '#lib/core/one-night/dice-party.ts';
	import type { NightRules } from '#lib/core/one-night/rules.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { SeatPicks } from '#lib/features/table-game/seat-picks.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import DiceEnd from './DiceEnd.svelte';
	import DiceResult from './DiceResult.svelte';
	import DiceTurn from './DiceTurn.svelte';
	import RoomTable from './RoomTable.svelte';

	/**
	 * The Pie Thief on each player's own device (Trevor, 2026-12-18: "Design for multiple
	 * options"), as Before Sunup's (OneNightRoomPlay): everyone takes their night turn at once, the
	 * day clock runs, each votes on their own phone, and every role and die is shown. The room
	 * sends this phone its own seat only (core/party).
	 */
	interface Props {
		rules: NightRules;
		room: PartyRoom<DiceTableView, DiceSeatView>;
		table: DiceTableView;
	}

	let { rules, room, table }: Props = $props();
	const act = (action: DiceAction) => room.act(action);
	const picks = new SeatPicks();
</script>

<RoomTable {rules} {room} {table} testid={rules.id} {picks}>
	{#snippet middle()}
		{#if table.end}<DiceResult {rules} end={table.end} players={table.players} />{/if}
	{/snippet}
	{#snippet turn(mine)}
		<DiceTurn
			{rules}
			view={mine}
			players={table.players}
			{picks}
			{act}
			doneLabel={t('one-night.doneOwn')}
		/>
	{/snippet}
	{#snippet end(end)}
		<DiceEnd {rules} {end} players={table.players} />
	{/snippet}
</RoomTable>
