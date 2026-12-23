<script lang="ts">
	import type { ClueSeatView, ClueTableView } from '#lib/core/word-games/clues-party.ts';
	import type { ClueSetup as Setup } from '#lib/core/word-games/clues.ts';
	import { wordRules } from '#lib/core/word-games/rules.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { untrack } from 'svelte';
	import { clueGame } from './clue-games.svelte.ts';
	import CluePlay from './CluePlay.svelte';
	import ClueRoomPlay from './ClueRoomPlay.svelte';
	import ClueSetup from './ClueSetup.svelte';
	import type { RoomSetup } from './room-setup.ts';
	import WordGamePage from './WordGamePage.svelte';

	/**
	 * The own screen of a secret word game played by its file (Imposter, Undercover, A Fake
	 * Artist Goes to New York), however it is played. A page is for one game.
	 */
	let { game }: { game: string } = $props();

	const { rules, store } = untrack(() => ({ rules: wordRules(game), store: clueGame(game) }));
</script>

<WordGamePage id={rules.id} title={rules.name} {store}>
	{#snippet setup(room?: RoomSetup<Omit<Setup, 'players'>>)}
		<ClueSetup {rules} {store} {room} />
	{/snippet}
	{#snippet one()}<CluePlay {rules} {store} />{/snippet}
	{#snippet play(room: PartyRoom<ClueTableView, ClueSeatView>, table: ClueTableView)}
		<ClueRoomPlay {rules} {room} {table} />
	{/snippet}
</WordGamePage>
