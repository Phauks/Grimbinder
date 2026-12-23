<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import { isRoomsGame } from '#lib/core/two-rooms/rules.ts';
	import type {
		TwoRoomsAction,
		TwoRoomsSeatView,
		TwoRoomsTableView
	} from '#lib/core/two-rooms/two-rooms.ts';
	import { roomsGame } from '#lib/features/modes/table-games.ts';
	import { partyRoom } from '#lib/features/room/party-room.svelte.ts';
	import PartyLobby from '#lib/features/room/PartyLobby.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import { readLastSetup, saveLastSetup } from './last-setup.ts';
	import { setupProblemText } from './rooms-text.ts';
	import TwoRoomsPlay from './TwoRoomsPlay.svelte';
	import TwoRoomsSetup from './TwoRoomsSetup.svelte';

	/**
	 * The own screen of a game of two rooms played by its file (Two Rooms and a Boom, or one
	 * someone made). With no room code it is the host's, opened from New game's Create: this
	 * device's room becomes the game's lobby, the host sets the game up (Trevor, 2026-12-18: New
	 * game only picks the game), and starts it with everyone who joined. With a code (`#code`,
	 * from Join game) it is a player's, by the file the room sent. Everyone, the host too, plays
	 * on their own phone. A page is for one game.
	 */
	let { game }: { game: string } = $props();

	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)) ?? undefined);
	const held = $derived(roomsGame(game));
	const room = partyRoom<TwoRoomsTableView, TwoRoomsSeatView>(
		untrack(() => game),
		() => fromLink,
		() => (isRoomsGame(game) ? undefined : held)
	);
	const rules = $derived(room.file && 'rooms' in room.file ? room.file : held);

	let setup = $state(untrack(() => held && readLastSetup(held)));
	const problem = $derived.by(() => {
		if (room.offline) return t('room.party.offline');
		return rules && setup && setupProblemText(rules, room.lobby.length, setup);
	});
	function start() {
		if (!setup) return;
		saveLastSetup(game, setup);
		room.start(setup);
	}
	const act = (action: TwoRoomsAction) => room.act(action);
</script>

{#snippet choices()}{#if rules && setup}<TwoRoomsSetup {rules} bind:setup />{/if}{/snippet}

{#if !rules}
	<!-- A phone waits here for the room to send the game's file; without a room, there is none. -->
	<Page title={t('modes.game.partyGames')} gameMenu>
		<p class="missing" data-testid="two-rooms-missing">
			{fromLink ? t('two-rooms.waitingStart') : t('elections.missing')}
		</p>
	</Page>
{:else}
	<GameCallSound />
	{#if room.table}
		<TwoRoomsPlay
			{rules}
			table={room.table}
			mine={room.mine}
			received={room.received}
			hosting={room.hosting}
			{act}
			onnewgame={() => room.newGame()}
		/>
	{:else}
		<Page title={rules.name} gameMenu>
			<Panel first second={room.hosting && setup ? choices : undefined}>
				<PartyLobby {room} testid="two-rooms" />
			</Panel>
			{#if room.hosting && setup}<SetupProblem {problem} onstart={start} />{/if}
		</Page>
	{/if}
{/if}

<style>
	.missing {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
