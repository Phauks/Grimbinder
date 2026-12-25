<script lang="ts">
	import { shownFlags } from '#lib/core/profile/flags.ts';
	import { joinedRoom } from '#lib/features/room/joined-room.svelte.ts';
	import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
	import Avatar from '#lib/ui/seating/Avatar.svelte';
	import { avatarPicture } from './avatar-picture.svelte.ts';
	import { playerSettings } from './player-settings.svelte.ts';

	/**
	 * The player's own avatar from their Profile, in their laurel (Trevor, 2026-10-28; no
	 * character token over it, 2026-11-03). It fills the box its parent gives it: Settings' Profile
	 * button, and the middle of the friend code on Friends (2026-10-30).
	 */
	const name = $derived(joinedRoom.player?.view?.me.name ?? savedPlayerName());
</script>

<Avatar
	{name}
	avatar={playerSettings.current.avatar}
	picture={avatarPicture.url}
	frame={playerSettings.current.frame}
	flags={shownFlags(playerSettings.current.flags)}
	testid="profile-avatar"
/>
