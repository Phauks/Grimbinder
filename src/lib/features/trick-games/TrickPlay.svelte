<script lang="ts">
	import {
		momentOf,
		trickAct,
		trickSeatView,
		trickTableView,
		waitingFor,
		type TrickAction
	} from '#lib/core/trick-games/party.ts';
	import { powerOf, powerReady } from '#lib/core/trick-games/game.ts';
	import type { TrickStore } from './trick-games.svelte.ts';
	import TrickTable from './TrickTable.svelte';

	/**
	 * A trick-taking game on one device passed round: whoever's turn it is takes it, shows their
	 * cards and plays. Anyone may say they use their power; swapping a card takes the device.
	 */
	let { store }: { store: TrickStore } = $props();
	const game = $derived(store.game);
	/** Who took the device to swap their card, while that trick is on show. */
	let held = $state.raw<{ at: number; seat: number }>();
	const holder = $derived(
		game?.phase === 'trick' && held?.at === momentOf(game) ? held.seat : undefined
	);
	const seat = $derived(game && (waitingFor(game).at(0) ?? holder ?? game.taker));
	/** Who may use their power whoever holds the device; a swap's is offered without a look. */
	const holders = $derived(
		game?.players.flatMap((_, at) => {
			const kind = powerOf(game, at)?.does.kind;
			if (kind === 'zero' || kind === 'any-card') return [];
			if (kind === 'swap')
				return game.phase === 'trick' && !game.spent[at] && at !== holder ? [at] : [];
			return powerReady(game, at) ? [at] : [];
		})
	);

	function act(action: TrickAction, by = seat) {
		if (!game || by === undefined) return;
		const next = trickAct(game, by, action, Math.random);
		if (typeof next !== 'string') store.set(next);
	}
</script>

{#if game}
	{@const at = momentOf(game)}
	<TrickTable
		rules={game.rules}
		table={trickTableView(game)}
		me={seat === undefined ? undefined : trickSeatView(game, seat)}
		hosting
		one
		{holders}
		holding={holder !== undefined}
		onkeep={(power) => act({ type: 'keep', power })}
		onpass={(cards) => act({ type: 'pass', at, cards })}
		onplay={(card, power) => act({ type: 'play', at, card, ...(power ? { power } : {}) })}
		onpower={(use, by) => act({ type: 'power', at, ...use }, by)}
		onhold={(seat) => (held = { at, seat })}
		ontrade={(card, wanted) => act({ type: 'trade', at, card, wanted })}
		onnext={() => act({ type: 'next', at })}
		onnewgame={() => store.set(undefined)}
	/>
{/if}
