<script lang="ts">
	import {
		category,
		endTurn,
		markWord,
		nextRound,
		nextTurn,
		remarkWord,
		startTurn
	} from '#lib/core/word-games/heads-up.ts';
	import { headsUpTableView } from '#lib/core/word-games/heads-up-party.ts';
	import { headsUp } from './heads-up-game.svelte.ts';
	import HeadsUpFace from './HeadsUpFace.svelte';
	import HeadsUpTable from './HeadsUpTable.svelte';
	import { allowTilt } from './tilt-sensor.ts';

	/**
	 * Heads Up! on one phone passed round: whoever's turn it is starts it and holds the phone to
	 * their forehead, where it is the word and nothing else (HeadsUpFace); then the table goes
	 * over the words and passes the phone on.
	 */
	const game = $derived(headsUp.game);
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
	<HeadsUpTable
		table={headsUpTableView(game, Date.now())}
		clock={turn.clock}
		hosting
		one
		onstart={lift}
		onremark={(at) => headsUp.set(remarkWord(game, at))}
		onnext={() => headsUp.set(nextTurn(game))}
		onround={() => headsUp.set(nextRound(game))}
		onnewgame={() => headsUp.set(undefined)}
	/>
	{#if turn.phase === 'play' || (lifting && turn.phase === 'ready')}
		<HeadsUpFace
			name={game.players[turn.seat] ?? ''}
			category={category(game)}
			seconds={game.seconds}
			{turn}
			onstart={() => headsUp.set(startTurn(game, Date.now()))}
			onmark={(got) => {
				const next = markWord(game, got, Date.now());
				headsUp.set(next);
				if (next.turn.phase === 'review') lower();
			}}
			ontimeup={() => {
				headsUp.set(endTurn(game));
				lower();
			}}
			onleave={() => {
				headsUp.set(endTurn(game));
				lower();
			}}
		/>
	{/if}
{/if}
