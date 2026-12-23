<script lang="ts" generics="S, T, M">
	import { seatNames } from '#lib/core/one-night/table-votes.ts';
	import type { PartyFile } from '#lib/core/party/registry.ts';
	import type { PlayedOnGame } from '#lib/features/one-night/played-on.svelte.ts';
	import { partyRoom, type PartyRoom } from '#lib/features/room/party-room.svelte.ts';
	import PartyLobby from '#lib/features/room/PartyLobby.svelte';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import { untrack, type Snippet } from 'svelte';
	import type { RoomSetup } from './room-setup.ts';

	/**
	 * A word game in a room, each player on their own phone or computer. On the host's device
	 * (no `joined` code) its room becomes the game's lobby and its setup deals to everyone who
	 * joined; the host plays too once they give their name, or just shows the table. A device
	 * from Join game names itself and waits for the deal.
	 */
	interface Props {
		/** The game's party kind, which is its id everywhere. */
		id: PlayedOnGame;
		title: string;
		/** The game's file, for the room to play it from when the app doesn't bring the game. */
		file?: PartyFile;
		joined?: string;
		/** Told what the game was started with, to offer it again. */
		onstart: (setup: S) => void;
		setup: Snippet<[room: RoomSetup<S>]>;
		play: Snippet<[room: PartyRoom<T, M>, table: T]>;
	}

	let { id, title, file, joined, onstart, setup, play }: Props = $props();
	const room = partyRoom<T, M>(
		untrack(() => id),
		() => joined,
		() => file
	);
</script>

{#snippet seats()}<PartyLobby {room} testid={id} />{/snippet}

<GameCallSound />
{#if room.table}
	{@render play(room, room.table)}
{:else}
	<Page title={room.file?.name ?? title} gameMenu>
		{#if room.hosting}
			{@render setup({
				players: seatNames(room.lobby.map((m) => m.name)),
				seats,
				problem: room.offline ? t('room.party.offline') : undefined,
				onstart: (chosen) => {
					onstart(chosen);
					room.start(chosen);
				}
			})}
		{:else}
			{@render seats()}
			<p class="waiting">{t('one-night.waitingDeal')}</p>
		{/if}
	</Page>
{/if}

<style>
	.waiting {
		color: var(--on-surface-muted);
	}
</style>
