<script lang="ts">
	import type {
		BluffAction,
		BluffSeatView,
		BluffTableView
	} from '#lib/core/word-games/bluff-party.ts';
	import type { BluffRules } from '#lib/core/word-games/bluff-rules.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import BluffTable from './BluffTable.svelte';

	/**
	 * A game of made-up answers in a room, each player on their own phone or computer: the real answer shows
	 * on every device but the guesser's, which the room never sends it. The host's device opens
	 * the room and starts the game; the others name themselves and wait for it.
	 */
	interface Props {
		rules: BluffRules;
		room: PartyRoom<BluffTableView, BluffSeatView>;
		table: BluffTableView;
	}

	let { rules, room, table }: Props = $props();
	const act = (action: BluffAction) => room.act(action);
</script>

<BluffTable
	{rules}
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
