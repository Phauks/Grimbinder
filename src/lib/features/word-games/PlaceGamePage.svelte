<script lang="ts">
	import type {
		PlaceSeatView,
		PlaceTableSetup,
		PlaceTableView
	} from '#lib/core/word-games/place-party.ts';
	import { isPlaceGame } from '#lib/core/word-games/place-rules.ts';
	import { placeRulesOf } from '#lib/core/word-games/place.ts';
	import { placeGame } from '#lib/features/modes/table-games.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import { placeGameStore } from './place-games.svelte.ts';
	import PlacePlay from './PlacePlay.svelte';
	import PlaceRoomPlay from './PlaceRoomPlay.svelte';
	import PlaceSetup from './PlaceSetup.svelte';
	import type { RoomSetup } from './room-setup.ts';
	import WordGamePage from './WordGamePage.svelte';

	/**
	 * The own screen of a secret word game of places played by its file (Spyfall, or one someone
	 * made), however it is played. A page is for one game. A game in play keeps the file it
	 * started with, so it carries on once its file is gone from the Library, and a phone in a room
	 * plays by the file the room sent.
	 */
	let { game }: { game: string } = $props();

	const store = untrack(() => placeGameStore(game));
	const playing = $derived(store.game && placeRulesOf(store.game));
	const held = $derived(placeGame(game));
	const rules = $derived(held ?? playing);
</script>

<WordGamePage
	id={game}
	title={rules?.name ?? t('modes.game.wordGames')}
	file={isPlaceGame(game) ? undefined : rules}
	held={!!held}
	{store}
>
	{#snippet setup(room?: RoomSetup<PlaceTableSetup>)}
		{#if rules}<PlaceSetup {rules} {store} {room} />{/if}
	{/snippet}
	{#snippet one()}
		{#if playing}<PlacePlay rules={playing} {store} />{/if}
	{/snippet}
	{#snippet play(room: PartyRoom<PlaceTableView, PlaceSeatView>, table: PlaceTableView)}
		{@const sent = room.file && 'places' in room.file ? room.file : rules}
		{#if sent}<PlaceRoomPlay rules={sent} {room} {table} />{/if}
	{/snippet}
</WordGamePage>
