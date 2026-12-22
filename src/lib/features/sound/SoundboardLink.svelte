<script lang="ts">
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import RoomPeopleSounds from './RoomPeopleSounds.svelte';
	import { whenOffered } from './room-offer.svelte.ts';
	import { soundboard } from './soundboard.svelte.ts';

	/**
	 * The game's sounds' link to the board, for as long as the Storyteller's board, or the room's
	 * own screen, is up,
	 * whether or not the pane's Sounds is open (Trevor, 2026-11-18).
	 */

	// Play on (plan U10): sounds reach the Public Town and phones through this board's room,
	// and never sound here (Trevor, 2026-10-30).
	$effect(() => {
		if (!roomHost().code) return;
		// A pack's sound waits until the room has its pack, so the devices can load it.
		soundboard.town = whenOffered((command, who) =>
			roomHost().townSound(command, preferences.current.soundOutput, who)
		);
		return () => (soundboard.town = undefined);
	});

	// The volume follows Settings while a sound plays.
	$effect(() => {
		void preferences.current.soundVolume;
		soundboard.applyVolume();
	});
</script>

<RoomPeopleSounds />
