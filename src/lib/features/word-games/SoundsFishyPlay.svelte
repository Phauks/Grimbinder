<script lang="ts">
	import {
		answered,
		answering,
		called,
		nextTurn,
		skipped,
		stopped
	} from '#lib/core/word-games/sounds-fishy.ts';
	import {
		soundsFishySeatView,
		soundsFishyTableView
	} from '#lib/core/word-games/sounds-fishy-party.ts';
	import { soundsFishy } from './sounds-fishy-game.svelte.ts';
	import SoundsFishyTable from './SoundsFishyTable.svelte';

	/**
	 * Sounds Fishy on one phone passed round: each player but the Guesser holds to see their card
	 * and types their answer, then the phone goes to the Guesser with every answer on it.
	 */
	const game = $derived(soundsFishy.game);
	const writer = $derived(game ? answering(game).at(0) : undefined);
</script>

{#if game}
	<SoundsFishyTable
		table={soundsFishyTableView(game)}
		me={soundsFishySeatView(game, writer ?? game.turn.guesser)}
		hosting
		one
		onanswer={(text) => {
			if (writer !== undefined) soundsFishy.set(answered(game, writer, text));
		}}
		oncall={(seat) => soundsFishy.set(called(game, seat))}
		onstop={() => soundsFishy.set(stopped(game))}
		onnext={() => soundsFishy.set(nextTurn(game))}
		onswap={() => soundsFishy.set(skipped(game))}
		onnewgame={() => soundsFishy.set(undefined)}
	/>
{/if}
