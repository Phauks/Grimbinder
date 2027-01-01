<script lang="ts">
	import type { TrickSeatView, TrickSetup, TrickTableView } from '#lib/core/trick-games/party.ts';
	import { trickGame } from '#lib/features/modes/table-games.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import type { RoomSetup } from '#lib/features/word-games/room-setup.ts';
	import WordGamePage from '#lib/features/word-games/WordGamePage.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { untrack } from 'svelte';
	import { trickGameStore } from './trick-games.svelte.ts';
	import TrickPlay from './TrickPlay.svelte';
	import TrickRoomPlay from './TrickRoomPlay.svelte';
	import TrickSetupForm from './TrickSetup.svelte';

	/**
	 * The own screen of a trick-taking card game played by its file from the Library, however it
	 * is played. A page is for one game. A game in play keeps the file it started with, so it
	 * carries on once its file is gone from the Library, and a device in a room plays by the file
	 * the room sent.
	 */
	let { game }: { game: string } = $props();

	const store = untrack(() => trickGameStore(game));
	const held = $derived(trickGame(game));
	const rules = $derived(held ?? store.game?.rules);
</script>

<WordGamePage
	id={game}
	title={rules?.name ?? t('trick-games.kind')}
	file={rules}
	held={!!held}
	{store}
>
	{#snippet setup(room?: RoomSetup<TrickSetup>)}
		{#if rules}<TrickSetupForm {rules} {store} {room} />{/if}
	{/snippet}
	{#snippet one()}<TrickPlay {store} />{/snippet}
	{#snippet play(room: PartyRoom<TrickTableView, TrickSeatView>, table: TrickTableView)}
		{@const sent = room.file && 'deck' in room.file ? room.file : rules}
		{#if sent}<TrickRoomPlay rules={sent} {room} {table} />{/if}
	{/snippet}
</WordGamePage>
