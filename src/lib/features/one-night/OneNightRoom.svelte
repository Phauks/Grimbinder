<script lang="ts">
	import { untrack } from 'svelte';
	import { type CardSeatView, type CardTableView } from '#lib/core/one-night/cards-party.ts';
	import type { NightRules } from '#lib/core/one-night/rules.ts';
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
		rules: NightRules;
		joined?: string;
	}

	let { rules, joined }: Props = $props();
	const room = partyRoom<CardTableView, CardSeatView>(
		untrack(() => rules.id),
		() => joined
	);
</script>

<GameCallSound />
{#if room.table}
	<OneNightRoomPlay {rules} {room} table={room.table} />
{:else}
	<Page title={rules.name} gameMenu>
		{#if room.hosting}
			<OneNightSetup
				{rules}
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
