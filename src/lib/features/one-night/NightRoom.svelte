<script lang="ts">
	import { untrack } from 'svelte';
	import type { CardSeatView, CardTableView } from '#lib/core/one-night/cards-party.ts';
	import type { DiceSeatView, DiceTableView } from '#lib/core/one-night/dice-party.ts';
	import { isNightGame } from '#lib/core/one-night/rules.ts';
	import { seatNames } from '#lib/core/one-night/table-votes.ts';
	import { nightGame } from '#lib/features/modes/table-games.ts';
	import { partyRoom, type PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import PartyLobby from '#lib/features/room/PartyLobby.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import CheeseRoomPlay from './CheeseRoomPlay.svelte';
	import NightSetup from './NightSetup.svelte';
	import OneNightRoomPlay from './OneNightRoomPlay.svelte';

	/**
	 * A one night game in a room, each player on their own device. On the host's device (no
	 * `joined` code) its room becomes the game's lobby and its setup deals to everyone who joined;
	 * the host plays too once they give their name, or just runs the table. A phone from Join game
	 * names itself and waits for the deal; it needs no copy of the game's file, which the room
	 * sends it.
	 */
	interface Props {
		game: string;
		joined?: string;
	}

	let { game, joined }: Props = $props();
	// Each game has its own page, so the room's game is fixed for this screen's life.
	const room = partyRoom<CardTableView | DiceTableView, CardSeatView | DiceSeatView>(
		untrack(() => game),
		() => joined,
		() => (isNightGame(game) ? undefined : nightGame(game))
	);
	const rules = $derived(room.file && 'night' in room.file ? room.file : nightGame(game));
	const table = $derived(room.table);
	const testid = $derived(rules?.night.dice ? 'cheese-thief' : 'one-night');
</script>

<GameCallSound />
{#if !rules}
	<!-- A phone waits here for the room to send the game's file; without a room, there is none. -->
	<Page title={t('modes.game.oneNightGames')} gameMenu>
		<p class="waiting" data-testid="night-missing">
			{joined ? t('one-night.waitingDeal') : t('elections.missing')}
		</p>
	</Page>
{:else if table}
	{#if rules.night.cards}
		<OneNightRoomPlay
			{rules}
			room={room as PartyRoom<CardTableView, CardSeatView>}
			table={table as CardTableView}
		/>
	{:else}
		<CheeseRoomPlay
			{rules}
			room={room as PartyRoom<DiceTableView, DiceSeatView>}
			table={table as DiceTableView}
		/>
	{/if}
{:else}
	<Page title={rules.name} gameMenu>
		{#if room.hosting}
			<NightSetup
				{rules}
				players={seatNames(room.lobby.map((m) => m.name))}
				problem={room.offline ? t('room.party.offline') : undefined}
				deal={(setup) => room.start(setup)}
			>
				{#snippet seats()}<PartyLobby {room} {testid} />{/snippet}
			</NightSetup>
		{:else}
			<PartyLobby {room} {testid} />
			<p class="waiting">{t('one-night.waitingDeal')}</p>
		{/if}
	</Page>
{/if}

<style>
	.waiting {
		color: var(--on-surface-muted);
	}
</style>
