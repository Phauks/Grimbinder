<script lang="ts" generics="S, T, M">
	import { page } from '$app/state';
	import type { PartyFile } from '#lib/core/party/registry.ts';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { playedOn, type PlayedOnGame } from '#lib/features/one-night/played-on.svelte.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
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
		/** This device has the game's file: the app brings it, or it is in the Library. */
		held?: boolean;
		/** The game this device keeps, and the setup it was last started with. */
		store: { readonly game: unknown; remember(setup: S): void };
		/** Its setup, for one phone or for a room. */
		setup: Snippet<[room?: RoomSetup<S>]>;
		/** On one phone passed round. */
		one: Snippet;
		/** On each player's own device. */
		play: Snippet<[room: PartyRoom<T, M>, table: T]>;
	}

	let { id, title, file, held = true, store, setup, one, play }: Props = $props();
	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const on = $derived(fromLink ? 'devices' : playedOn.get(id));
	/** With no copy of its file here, only a game in play or a room has anything to show. */
	const shown = $derived(!!fromLink || held || (on !== 'devices' && !!store.game));
</script>

{#if !shown}
	<Page {title} gameMenu>
		<p class="missing" data-testid="word-game-missing">{t('elections.missing')}</p>
	</Page>
{:else if on === 'devices'}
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

<style>
	.missing {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
