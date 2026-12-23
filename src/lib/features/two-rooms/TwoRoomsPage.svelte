<script lang="ts">
	import { page } from '$app/state';
	import { normaliseRoomCode } from '#lib/core/sync/room-code.ts';
	import {
		TWO_ROOMS,
		type TwoRoomsAction,
		type TwoRoomsSeatView,
		type TwoRoomsTableView
	} from '#lib/core/two-rooms/two-rooms.ts';
	import { partyRoom } from '#lib/features/room/party-room.svelte.ts';
	import PartyLobby from '#lib/features/room/PartyLobby.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import SetupProblem from '#lib/features/word-games/SetupProblem.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import { readLastSetup, saveLastSetup } from './last-setup.ts';
	import TwoRoomsPlay from './TwoRoomsPlay.svelte';
	import TwoRoomsSetup from './TwoRoomsSetup.svelte';
	import { setupProblemText } from './two-rooms-text.ts';

	/**
	 * Two Rooms and a Boom's own screen. With no room code it is the host's, opened from New
	 * game's Create: this device's room becomes the game's lobby, the host sets the game up
	 * (Trevor, 2026-12-18: New game only picks the game), and starts it with everyone who
	 * joined. With a code (`#code`, from Join game) it is a player's. Everyone, the host too,
	 * plays on their own phone.
	 */
	const fromLink = $derived(normaliseRoomCode(page.url.hash.slice(1)));
	const room = partyRoom<TwoRoomsTableView, TwoRoomsSeatView>(
		TWO_ROOMS.kind,
		() => fromLink ?? undefined
	);

	let setup = $state(readLastSetup());
	const problem = $derived(
		room.offline ? t('room.party.offline') : setupProblemText(room.lobby.length, setup)
	);
	function start() {
		saveLastSetup(setup);
		room.start(setup);
	}
	const act = (action: TwoRoomsAction) => room.act(action);
</script>

{#snippet choices()}<TwoRoomsSetup bind:setup />{/snippet}

<GameCallSound />
{#if room.table}
	<TwoRoomsPlay
		table={room.table}
		mine={room.mine}
		received={room.received}
		hosting={room.hosting}
		{act}
		onnewgame={() => room.newGame()}
	/>
{:else}
	<Page title={t('two-rooms.name')} gameMenu>
		<Panel first second={room.hosting ? choices : undefined}>
			<PartyLobby {room} testid="two-rooms" />
		</Panel>
		{#if room.hosting}<SetupProblem {problem} onstart={start} />{/if}
	</Page>
{/if}
