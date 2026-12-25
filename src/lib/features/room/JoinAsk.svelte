<script lang="ts">
	import StorytellerSoundsAsk from '#lib/features/sound/StorytellerSoundsAsk.svelte';
	import { storytellerSounds } from '#lib/features/sound/storyteller-sounds.svelte.ts';
	import type { RoomPlayer } from './player.svelte.ts';
	import PlayerNameDialog from './PlayerNameDialog.svelte';
	import { playerName } from './room-memory.svelte.ts';

	/**
	 * What a device is asked once as it joins a game: its name with the Storyteller's sounds in the
	 * same dialog, or the sounds alone once it has a name (Trevor, 2026-12-23: the sounds were
	 * asked first, before anyone had said who they were).
	 */
	interface Props {
		player: RoomPlayer | undefined;
	}
	let { player }: Props = $props();

	const view = $derived(player?.view);
	const nameless = $derived(!view?.me.name && !playerName.current);
</script>

<!-- Once the room has said who this is. -->
{#if view && nameless}
	<PlayerNameDialog bind:open={storytellerSounds.asking} {player} />
{:else if view}
	<StorytellerSoundsAsk />
{/if}
