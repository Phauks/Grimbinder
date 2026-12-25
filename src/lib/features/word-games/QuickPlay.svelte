<script lang="ts">
	import {
		category,
		endTurn,
		markWord,
		nextRound,
		nextTurn,
		remarkWord,
		startTurn
	} from '#lib/core/word-games/quick.ts';
	import { quickTableView } from '#lib/core/word-games/quick-party.ts';
	import type { QuickRules } from '#lib/core/data/ruleset/read-quick.ts';
	import type { QuickStore } from './quick-games.svelte.ts';
	import QuickFace from './QuickFace.svelte';
	import QuickTable from './QuickTable.svelte';
	import { allowTilt } from './tilt-sensor.ts';

	/**
	 * A quick guessing game on one phone passed round: whoever's turn it is starts it and holds the phone to
	 * their forehead, where it is the word and nothing else (QuickFace); then the table goes
	 * over the words and passes the phone on.
	 */
	interface Props {
		rules: QuickRules;
		store: QuickStore;
	}

	let { rules, store }: Props = $props();
	const game = $derived(store.game);
	/** Start was tapped: the phone is on its way to the forehead. */
	let lifting = $state(false);

	async function lift() {
		// Both only from the tap itself.
		const allowed = allowTilt();
		wide();
		await allowed;
		lifting = true;
	}
	/** Fills the screen, long side up, where the browser lets a page (not on iPhone). */
	function wide() {
		if (!document.fullscreenEnabled) return;
		type Locks = { lock?: (to: string) => Promise<void> };
		void document.documentElement
			.requestFullscreen()
			.then(() => (screen.orientation as unknown as Locks).lock?.('landscape'))
			.catch(() => {});
	}
	function lower() {
		lifting = false;
		if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
	}
</script>

{#if game}
	{@const { turn } = game}
	<QuickTable
		{rules}
		table={quickTableView(game, Date.now())}
		clock={turn.clock}
		hosting
		one
		onstart={lift}
		onremark={(at) => store.set(remarkWord(game, at))}
		onnext={() => store.set(nextTurn(game))}
		onround={() => store.set(nextRound(game))}
		onnewgame={() => store.set(undefined)}
	/>
	{#if turn.phase === 'play' || (lifting && turn.phase === 'ready')}
		<QuickFace
			{rules}
			name={game.players[turn.seat] ?? ''}
			category={category(game)}
			seconds={game.seconds}
			{turn}
			onstart={() => store.set(startTurn(game, Date.now()))}
			onmark={(got) => {
				const next = markWord(game, got, Date.now());
				store.set(next);
				if (next.turn.phase === 'review') lower();
			}}
			ontimeup={() => {
				store.set(endTurn(game));
				lower();
			}}
			onleave={() => {
				store.set(endTurn(game));
				lower();
			}}
		/>
	{/if}
{/if}
