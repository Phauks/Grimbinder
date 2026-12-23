<script lang="ts">
	import type {
		QuickSeatView,
		QuickTableSetup,
		QuickTableView
	} from '#lib/core/word-games/quick-party.ts';
	import { isQuickGame } from '#lib/core/word-games/quick-rules.ts';
	import { quickRulesOf } from '#lib/core/word-games/quick.ts';
	import { quickGame } from '#lib/features/modes/table-games.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import { quickGameStore } from './quick-games.svelte.ts';
	import QuickPlay from './QuickPlay.svelte';
	import QuickRoomPlay from './QuickRoomPlay.svelte';
	import QuickSetup from './QuickSetup.svelte';
	import type { RoomSetup } from './room-setup.ts';
	import WordGamePage from './WordGamePage.svelte';

	/**
	 * The own screen of a quick guessing game played by its file (Heads Up!, or one someone
	 * made), however it is played. A page is for one game. A game in play keeps the file it
	 * started with, so it carries on once its file is gone from the Library, and a phone in a room
	 * plays by the file the room sent.
	 */
	let { game }: { game: string } = $props();

	const store = untrack(() => quickGameStore(game));
	const playing = $derived(store.game && quickRulesOf(store.game));
	const held = $derived(quickGame(game));
	const rules = $derived(held ?? playing);
</script>

<WordGamePage
	id={game}
	title={rules?.name ?? t('modes.game.wordGames')}
	file={isQuickGame(game) ? undefined : rules}
	held={!!held}
	{store}
>
	{#snippet setup(room?: RoomSetup<QuickTableSetup>)}
		{#if rules}<QuickSetup {rules} {store} {room} />{/if}
	{/snippet}
	{#snippet one()}
		{#if playing}<QuickPlay rules={playing} {store} />{/if}
	{/snippet}
	{#snippet play(room: PartyRoom<QuickTableView, QuickSeatView>, table: QuickTableView)}
		{@const sent = room.file && 'words' in room.file ? room.file : rules}
		{#if sent}<QuickRoomPlay rules={sent} {room} {table} />{/if}
	{/snippet}
</WordGamePage>
