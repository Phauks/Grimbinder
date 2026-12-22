<script lang="ts">
	import type {
		FakeArtistSeatView,
		FakeArtistTableView
	} from '#lib/core/word-games/fake-artist-party.ts';
	import type { PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fakeArtist } from './fake-artist-game.svelte.ts';
	import FakeArtistPlay from './FakeArtistPlay.svelte';
	import FakeArtistRoomPlay from './FakeArtistRoomPlay.svelte';
	import FakeArtistSetup from './FakeArtistSetup.svelte';
	import WordGamePage from './WordGamePage.svelte';

	/** A Fake Artist Goes to New York's own screen, however it is played. */
</script>

<WordGamePage id="fake-artist" title={t('word-games.fake-artist')} store={fakeArtist}>
	{#snippet setup(room)}<FakeArtistSetup {room} />{/snippet}
	{#snippet one()}<FakeArtistPlay />{/snippet}
	{#snippet play(
		room: PartyRoom<FakeArtistTableView, FakeArtistSeatView>,
		table: FakeArtistTableView
	)}
		<FakeArtistRoomPlay {room} {table} />
	{/snippet}
</WordGamePage>
