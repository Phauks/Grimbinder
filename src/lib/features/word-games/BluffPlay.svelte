<script lang="ts">
	import {
		answered,
		answering,
		called,
		nextTurn,
		skipped,
		stopped
	} from '#lib/core/word-games/bluff.ts';
	import { bluffSeatView, bluffTableView } from '#lib/core/word-games/bluff-party.ts';
	import type { BluffRules } from '#lib/core/word-games/bluff-rules.ts';
	import type { BluffStore } from './bluff-games.svelte.ts';
	import BluffTable from './BluffTable.svelte';

	/**
	 * A game of made-up answers on one phone passed round: each player but the one guessing holds to see their card
	 * and types their answer, then the phone goes to them with every answer on it.
	 */
	interface Props {
		rules: BluffRules;
		store: BluffStore;
	}

	let { rules, store }: Props = $props();
	const game = $derived(store.game);
	const writer = $derived(game ? answering(game).at(0) : undefined);
</script>

{#if game}
	<BluffTable
		{rules}
		table={bluffTableView(game)}
		me={bluffSeatView(game, writer ?? game.turn.guesser)}
		hosting
		one
		onanswer={(text) => {
			if (writer !== undefined) store.set(answered(game, writer, text));
		}}
		oncall={(seat) => store.set(called(game, seat))}
		onstop={() => store.set(stopped(game))}
		onnext={() => store.set(nextTurn(game))}
		onswap={() => store.set(skipped(game))}
		onnewgame={() => store.set(undefined)}
	/>
{/if}
