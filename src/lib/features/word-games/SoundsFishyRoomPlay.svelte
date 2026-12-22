<script lang="ts">
	import type {
		SoundsFishyAction,
		SoundsFishySeatView,
		SoundsFishyTableView
	} from '#lib/core/word-games/sounds-fishy-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import SoundsFishyTable from './SoundsFishyTable.svelte';

	/**
	 * Sounds Fishy in a room, each player on their own phone or computer: the real answer shows
	 * on every device but the Guesser's, which the room never sends it. The host's device opens
	 * the room and starts the game; the others name themselves and wait for it.
	 */
	interface Props {
		room: PartyRoom<SoundsFishyTableView, SoundsFishySeatView>;
		table: SoundsFishyTableView;
	}

	let { room, table }: Props = $props();
	const act = (action: SoundsFishyAction) => room.act(action);
</script>

<SoundsFishyTable
	{table}
	me={room.mine}
	hosting={room.hosting}
	onanswer={(text) => act({ type: 'answer', at: table.at, text })}
	oncall={(seat) => act({ type: 'call', seat })}
	onstop={() => act({ type: 'stop' })}
	onnext={() => {
		const next = { type: 'next', at: table.at } as const;
		if (room.mine) act(next);
		else room.hostAct(next);
	}}
	onswap={() => room.hostAct({ type: 'swap' })}
	onskip={() => room.hostAct({ type: 'skip' })}
	onnewgame={() => room.newGame()}
/>
