<script lang="ts" generics="S, T, M">
	import { page } from '$app/state';
	import type { PartyFile } from '#lib/core/party/registry.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { playedOn, type PlayedOnGame } from '#lib/features/one-night/played-on.svelte.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import type { Snippet } from 'svelte';
	import type { RoomSetup } from './room-setup.ts';
	import WordGameRoom from './WordGameRoom.svelte';

	/**
	 * A word game's own screen: played the way its setup last chose (one phone passed round, or
	 * each player's own device in a room), or, opened from Join game with a room's code in the
	 * URL hash, as a player in that room.
	 */
	interface Props {
		id: PlayedOnGame;
		title: string;
		/** The game's file, for a room to play it from when the app doesn't bring the game. */
		file?: PartyFile;
		/** The game this device keeps, and the setup it was last started with. */
		store: { readonly game: unknown; remember(setup: S): void };
		/** Its setup, for one phone or for a room. */
		setup: Snippet<[room?: RoomSetup<S>]>;
		/** On one phone passed round. */
		one: Snippet;
		/** On each player's own device. */
		play: Snippet<[room: PartyRoom<T, M>, table: T]>;
	}

	let { id, title, file, store, setup, one, play }: Props = $props();
	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const on = $derived(fromLink ? 'devices' : playedOn.get(id));
</script>

{#if on === 'devices'}
	<WordGameRoom
		{id}
		{title}
		{file}
		joined={fromLink}
		onstart={(chosen: S) => store.remember(chosen)}
		{setup}
		{play}
	/>
{:else if store.game}
	{@render one()}
{:else}
	<Page {title} gameMenu>{@render setup()}</Page>
{/if}
