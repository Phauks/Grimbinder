<script lang="ts">
	import {
		ONE_NIGHT_PARTY,
		type OneNightSeatView,
		type OneNightTableView
	} from '#lib/core/one-night/one-night-party.ts';
	import { seatNames } from '#lib/core/one-night/table-votes.ts';
	import { partyRoom } from '#lib/features/room/party-room.svelte.ts';
	import PartyLobby from '#lib/features/room/PartyLobby.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import { oneNight } from './one-night-game.svelte.ts';
	import OneNightRoomPlay from './OneNightRoomPlay.svelte';
	import OneNightSetup from './OneNightSetup.svelte';

	/**
	 * One Night in a room, each player on their own device. On the host's device (no `joined`
	 * code) its room becomes the game's lobby and its setup deals to everyone who joined; the
	 * host plays too once they give their name, or just runs the table. A phone from Join game
	 * names itself and waits for the deal.
	 */
	interface Props {
		joined?: string;
	}

	let { joined }: Props = $props();
	const room = partyRoom<OneNightTableView, OneNightSeatView>(ONE_NIGHT_PARTY.kind, () => joined);
</script>

<GameCallSound />
{#if room.table}
	<OneNightRoomPlay {room} table={room.table} />
{:else}
	<Page title={t('one-night.oneNight')} gameMenu>
		{#if room.hosting}
			<OneNightSetup
				players={seatNames(room.lobby.map((m) => m.name))}
				problem={room.offline ? t('room.party.offline') : undefined}
				onstart={(setup) => {
					oneNight.remember(setup);
					room.start(setup);
				}}
			>
				{#snippet seats()}<PartyLobby {room} testid="one-night" />{/snippet}
			</OneNightSetup>
		{:else}
			<PartyLobby {room} testid="one-night" />
			<p class="waiting">{t('one-night.waitingDeal')}</p>
		{/if}
	</Page>
{/if}

<style>
	.waiting {
		color: var(--on-surface-muted);
	}
</style>
