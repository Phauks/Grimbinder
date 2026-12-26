<script lang="ts">
	import PlayerNameDialog from '#lib/features/room/PlayerNameDialog.svelte';
	import { playerName } from '#lib/features/room/room-memory.svelte.ts';
	import type { RoomBefore } from './room-before.svelte.ts';

	/**
	 * This device's name in the Room and at its open table: everyone there has one, so a device
	 * with none kept is asked for it once.
	 */
	let { room, open = $bindable() }: { room: RoomBefore; open: boolean } = $props();

	let asked = false;
	$effect(() => {
		const here = room.player?.view ?? room.player?.waiting;
		if (asked || !here || here.me.name || playerName.current) return;
		asked = true;
		open = true;
	});
</script>

<PlayerNameDialog bind:open player={room.player} askSounds={!room.hosting} />
