<script lang="ts">
	import type { AskSeatView, AskTableSetup, AskTableView } from '#lib/core/word-games/ask-party.ts';
	import { isAskGame } from '#lib/core/word-games/ask-rules.ts';
	import { askRulesOf } from '#lib/core/word-games/ask.ts';
	import { askGame } from '#lib/features/modes/table-games.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import { askGameStore } from './ask-games.svelte.ts';
	import AskPlay from './AskPlay.svelte';
	import AskRoomPlay from './AskRoomPlay.svelte';
	import AskSetup from './AskSetup.svelte';
	import type { RoomSetup } from './room-setup.ts';
	import WordGamePage from './WordGamePage.svelte';

	/**
	 * The own screen of a secret word game of questions played by its file (Insider, Werewords,
	 * or one someone made), however it is played. A page is for one game. A game in play keeps
	 * the file it started with, so it carries on once its file is gone from the Library, and a
	 * phone in a room plays by the file the room sent.
	 */
	let { game }: { game: string } = $props();

	const store = untrack(() => askGameStore(game));
	const playing = $derived(store.game && askRulesOf(store.game));
	const held = $derived(askGame(game));
	const rules = $derived(held ?? playing);
</script>

<WordGamePage
	id={game}
	title={rules?.name ?? t('modes.game.wordGames')}
	file={isAskGame(game) ? undefined : rules}
	held={!!held}
	{store}
>
	{#snippet setup(room?: RoomSetup<AskTableSetup>)}
		{#if rules}<AskSetup {rules} {store} {room} />{/if}
	{/snippet}
	{#snippet one()}
		{#if playing}<AskPlay rules={playing} {store} />{/if}
	{/snippet}
	{#snippet play(room: PartyRoom<AskTableView, AskSeatView>, table: AskTableView)}
		{@const sent = room.file && 'ending' in room.file ? room.file : rules}
		{#if sent}<AskRoomPlay rules={sent} {room} {table} />{/if}
	{/snippet}
</WordGamePage>
