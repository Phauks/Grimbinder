<script lang="ts">
	import { page } from '$app/state';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { playedOn } from '#lib/features/one-night/played-on.svelte.ts';
	import { fakeArtist } from './fake-artist-game.svelte.ts';
	import FakeArtistPlay from './FakeArtistPlay.svelte';
	import FakeArtistRoom from './FakeArtistRoom.svelte';
	import FakeArtistSetup from './FakeArtistSetup.svelte';

	/**
	 * A Fake Artist Goes to New York's own screen: played the way its setup last chose (one
	 * device passed round, or each player's own in a room), or, opened from Join game with a
	 * room's code in the URL hash, as a player in that room.
	 */
	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const on = $derived(fromLink ? 'devices' : playedOn.get('fake-artist'));
</script>

{#if on === 'devices'}
	<FakeArtistRoom joined={fromLink} />
{:else if fakeArtist.game}
	<FakeArtistPlay />
{:else}
	<FakeArtistSetup />
{/if}
