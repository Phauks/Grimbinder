<script lang="ts">
	import type {
		BluffSeatView,
		BluffTableSetup,
		BluffTableView
	} from '#lib/core/word-games/bluff-party.ts';
	import { isBluffGame } from '#lib/core/word-games/bluff-rules.ts';
	import { bluffRulesOf } from '#lib/core/word-games/bluff.ts';
	import { bluffGame } from '#lib/features/modes/table-games.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import { bluffGameStore } from './bluff-games.svelte.ts';
	import BluffPlay from './BluffPlay.svelte';
	import BluffRoomPlay from './BluffRoomPlay.svelte';
	import BluffSetup from './BluffSetup.svelte';
	import type { RoomSetup } from './room-setup.ts';
	import WordGamePage from './WordGamePage.svelte';

	/**
	 * The own screen of a game of made-up answers played by its file (Sounds Fishy, or one someone
	 * made), however it is played. A page is for one game. A game in play keeps the file it
	 * started with, so it carries on once its file is gone from the Library, and a phone in a room
	 * plays by the file the room sent.
	 */
	let { game }: { game: string } = $props();

	const store = untrack(() => bluffGameStore(game));
	const playing = $derived(store.game && bluffRulesOf(store.game));
	const held = $derived(bluffGame(game));
	const rules = $derived(held ?? playing);
</script>

<WordGamePage
	id={game}
	title={rules?.name ?? t('modes.game.wordGames')}
	file={isBluffGame(game) ? undefined : rules}
	held={!!held}
	{store}
>
	{#snippet setup(room?: RoomSetup<BluffTableSetup>)}
		{#if rules}<BluffSetup {rules} {store} {room} />{/if}
	{/snippet}
	{#snippet one()}
		{#if playing}<BluffPlay rules={playing} {store} />{/if}
	{/snippet}
	{#snippet play(room: PartyRoom<BluffTableView, BluffSeatView>, table: BluffTableView)}
		{@const sent = room.file && 'answers' in room.file ? room.file : rules}
		{#if sent}<BluffRoomPlay rules={sent} {room} {table} />{/if}
	{/snippet}
</WordGamePage>
