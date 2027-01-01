<script lang="ts">
	import type { TrickRules } from '#lib/core/data/ruleset/read-trick.ts';
	import type { TrickAction, TrickSeatView, TrickTableView } from '#lib/core/trick-games/party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import TrickTable from './TrickTable.svelte';

	/**
	 * A trick-taking game in a room, each player on their own device, which the room sends no
	 * cards but their own. The host's device opens the room and starts the game; it may go on for
	 * someone who has left, and has no cards when it only runs the room.
	 */
	interface Props {
		rules: TrickRules;
		room: PartyRoom<TrickTableView, TrickSeatView>;
		table: TrickTableView;
	}

	let { rules, room, table }: Props = $props();
	const at = $derived(table.at);
	const act = (action: TrickAction) => room.act(action);
</script>

<TrickTable
	{rules}
	{table}
	me={room.mine}
	hosting={room.hosting}
	mayGoOn={!!room.mine || room.hosting}
	onkeep={(power) => act({ type: 'keep', power })}
	onpass={(cards) => act({ type: 'pass', at, cards })}
	onplay={(card, power) => act({ type: 'play', at, card, ...(power ? { power } : {}) })}
	onpower={(use) => act({ type: 'power', at, ...use })}
	ontrade={(card, wanted) => act({ type: 'trade', at, card, wanted })}
	onnext={() => {
		const next = { type: 'next', at } as const;
		if (room.mine) act(next);
		else room.hostAct(next);
	}}
	onskip={room.hosting ? () => room.hostAct({ type: 'skip', at }) : undefined}
	onnewgame={() => room.newGame()}
/>
