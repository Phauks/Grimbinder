<script lang="ts">
	import { isWordGame } from '#lib/core/word-games/rules.ts';
	import type { ClueSeatView, ClueTableView } from '#lib/core/word-games/clues-party.ts';
	import { rulesOf, type ClueSetup as Setup } from '#lib/core/word-games/clues.ts';
	import { wordGame } from '#lib/features/modes/table-games.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import { clueGame } from './clue-games.svelte.ts';
	import CluePlay from './CluePlay.svelte';
	import ClueRoomPlay from './ClueRoomPlay.svelte';
	import ClueSetup from './ClueSetup.svelte';
	import type { RoomSetup } from './room-setup.ts';
	import WordGamePage from './WordGamePage.svelte';

	/**
	 * The own screen of a secret word game played by its file (Imposter, Crossed Wires, A Fake
	 * Artist Goes to New York, or one someone made), however it is played. A page is for one
	 * game. A game in play keeps the file it started with, so it carries on once its file is gone
	 * from the Library, and a phone in a room plays by the file the room sent.
	 */
	let { game }: { game: string } = $props();

	const store = untrack(() => clueGame(game));
	const playing = $derived(store.game && rulesOf(store.game));
	const held = $derived(wordGame(game));
	const rules = $derived(held ?? playing);
</script>

<WordGamePage
	id={game}
	title={rules?.name ?? t('modes.game.wordGames')}
	file={isWordGame(game) ? undefined : rules}
	held={!!held}
	{store}
>
	{#snippet setup(room?: RoomSetup<Omit<Setup, 'players'>>)}
		{#if rules}<ClueSetup {rules} {store} {room} />{/if}
	{/snippet}
	{#snippet one()}
		{#if playing}<CluePlay rules={playing} {store} />{/if}
	{/snippet}
	{#snippet play(room: PartyRoom<ClueTableView, ClueSeatView>, table: ClueTableView)}
		{@const sent = room.file && 'clues' in room.file ? room.file : rules}
		{#if sent}<ClueRoomPlay rules={sent} {room} {table} />{/if}
	{/snippet}
</WordGamePage>
