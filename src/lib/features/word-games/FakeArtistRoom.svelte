<script lang="ts">
	import {
		FAKE_ARTIST_PARTY,
		type FakeArtistSeatView,
		type FakeArtistTableView
	} from '#lib/core/word-games/fake-artist-party.ts';
	import { seatNames } from '#lib/core/one-night/table-votes.ts';
	import { partyRoom } from '#lib/features/room/party-room.svelte.ts';
	import PartyLobby from '#lib/features/room/PartyLobby.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { fakeArtist } from './fake-artist-game.svelte.ts';
	import FakeArtistRoomPlay from './FakeArtistRoomPlay.svelte';
	import FakeArtistSetup from './FakeArtistSetup.svelte';

	/**
	 * A Fake Artist Goes to New York in a room, each player on their own phone or computer. On
	 * the host's device (no `joined` code) its room becomes the game's lobby and its setup deals
	 * to everyone who joined; the host plays too once they give their name, or just shows the
	 * drawing to the table. A device from Join game names itself and waits for the deal.
	 */
	interface Props {
		joined?: string;
	}

	let { joined }: Props = $props();
	const room = partyRoom<FakeArtistTableView, FakeArtistSeatView>(
		FAKE_ARTIST_PARTY.kind,
		() => joined
	);
</script>

{#snippet seats()}<PartyLobby {room} testid="fake-artist" />{/snippet}

<GameCallSound />
{#if room.table}
	<FakeArtistRoomPlay {room} table={room.table} />
{:else if room.hosting}
	<FakeArtistSetup
		room={{
			players: seatNames(room.lobby.map((m) => m.name)),
			seats,
			problem: room.offline ? t('room.party.offline') : undefined,
			onstart: (setup) => {
				fakeArtist.remember(setup);
				room.start(setup);
			}
		}}
	/>
{:else}
	{@render seats()}
	<p class="waiting">{t('one-night.waitingDeal')}</p>
{/if}

<style>
	.waiting {
		color: var(--on-surface-muted);
	}
</style>
