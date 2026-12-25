<script lang="ts">
	import type {
		QuickAction,
		QuickSeatView,
		QuickTableView
	} from '#lib/core/word-games/quick-party.ts';
	import type { QuickRules } from '#lib/core/data/ruleset/read-quick.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { roomClock } from '#lib/features/room/room-clock.ts';
	import QuickTable from './QuickTable.svelte';

	/**
	 * A quick guessing game in a room, each player on their own phone or computer (Trevor, 2026-12-22): the
	 * word shows on every device but the guesser's, which the room never sends it. The host's
	 * device opens the room and starts the game; the others name themselves and wait for it.
	 */
	interface Props {
		rules: QuickRules;
		room: PartyRoom<QuickTableView, QuickSeatView>;
		table: QuickTableView;
	}

	let { rules, room, table }: Props = $props();
	const act = (action: QuickAction) => room.act(action);
	/** What anyone may do: the host's own device may do it without a seat too. */
	const anyone = (action: QuickAction) => (room.mine ? room.act(action) : room.hostAct(action));
</script>

<QuickTable
	{rules}
	{table}
	clock={roomClock(table.clock, room.received)}
	word={room.mine?.word}
	seat={room.mine?.seat}
	hosting={room.hosting}
	onstart={() => act({ type: 'start' })}
	onmark={(got) => act({ type: 'mark', at: table.got + table.passed, got })}
	ontimeup={() => anyone({ type: 'time' })}
	onremark={(at) => anyone({ type: 'remark', at })}
	onnext={() => anyone({ type: 'next', turn: table.turn })}
	onskip={() => room.hostAct({ type: 'skip' })}
	onround={() => room.hostAct({ type: 'round' })}
	onnewgame={() => room.newGame()}
/>
