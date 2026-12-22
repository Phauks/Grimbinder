<script lang="ts">
	import {
		CHEESE_PARTY,
		type CheeseSeatView,
		type CheeseTableView
	} from '#lib/core/one-night/cheese-party.ts';
	import { seatNames } from '#lib/core/one-night/table-votes.ts';
	import { partyRoom } from '#lib/features/room/party-room.svelte.ts';
	import PartyLobby from '#lib/features/room/PartyLobby.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import { cheeseThief } from './cheese-game.svelte.ts';
	import CheeseRoomPlay from './CheeseRoomPlay.svelte';
	import CheeseSetup from './CheeseSetup.svelte';

	/**
	 * Cheese Thief in a room, each player on their own device. On the host's device (no `joined`
	 * code) its room becomes the game's lobby and its setup deals to everyone who joined; the
	 * host plays too once they give their name, or just runs the table. A phone from Join game
	 * names itself and waits for the deal.
	 */
	interface Props {
		joined?: string;
	}

	let { joined }: Props = $props();
	const room = partyRoom<CheeseTableView, CheeseSeatView>(CHEESE_PARTY.kind, () => joined);
</script>

<GameCallSound />
{#if room.table}
	<CheeseRoomPlay {room} table={room.table} />
{:else}
	<Page title={t('one-night.cheeseThief')} gameMenu>
		{#if room.hosting}
			<CheeseSetup
				players={seatNames(room.lobby.map((m) => m.name))}
				problem={room.offline ? t('room.party.offline') : undefined}
				onstart={(setup) => {
					cheeseThief.remember(setup);
					room.start(setup);
				}}
			>
				{#snippet seats()}<PartyLobby {room} testid="cheese-thief" />{/snippet}
			</CheeseSetup>
		{:else}
			<PartyLobby {room} testid="cheese-thief" />
			<p class="waiting">{t('one-night.waitingDeal')}</p>
		{/if}
	</Page>
{/if}

<style>
	.waiting {
		color: var(--on-surface-muted);
	}
</style>
