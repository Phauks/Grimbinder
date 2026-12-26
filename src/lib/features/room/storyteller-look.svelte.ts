/**
 * The Storyteller's own look in the room (Trevor, 2026-10-30: "should send avatar and laurels
 * as well. we should have parity or use same feature when sharing storyteller and player
 * information"): the Profile's avatar, laurel, picture, tag-line and details, as a player's phone sends its own
 * (player.svelte.ts `sendLook`), so phones open the Storyteller's profile as they open a
 * player's. The picture goes up as one of the room's pictures, once per room.
 */
import type { PublicStoryteller } from '#lib/core/sync/public-projection.ts';
import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
import { avatarCheck } from '#lib/features/player/avatar-check.svelte.ts';
import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
import { hostRoom } from './host-storage.ts';
import { PictureRefused, uploadRoomImage } from './room-images.ts';

/** The picture's name in the room it went up to, for the picture it was. */
let uploaded = $state.raw<{ url: string; code: string; hash: string }>();

function upload(url: string, code: string): void {
	const stored = hostRoom.read();
	const blob = avatarPicture.blob();
	if (!blob || stored?.code !== code) return;
	blob
		.then((image) => uploadRoomImage(code, stored.key, image))
		.then((hash) => {
			if (avatarPicture.url === url) uploaded = { url, code, hash };
		})
		// Not shared until the next publish tries again: the initials stand in.
		.catch((error: unknown) => {
			if (error instanceof PictureRefused) void avatarCheck.refused(error.state);
		});
}

/** The Storyteller's look for the room `code`, starting the picture's upload if it isn't up. */
export function storytellerLook(code: string | undefined): PublicStoryteller | undefined {
	const { avatar, frame, pronouns, flavour: tagline, details } = playerSettings.current;
	const achievements = achievementSets.profile;
	const url = avatarPicture.url;
	let picture: string | undefined;
	if (url && code) {
		if (uploaded?.url === url && uploaded.code === code) picture = uploaded.hash;
		else upload(url, code);
	}
	const look: PublicStoryteller = {
		...(avatar ? { avatar } : {}),
		...(frame ? { frame } : {}),
		...(picture ? { picture } : {}),
		...(pronouns ? { pronouns } : {}),
		...(tagline ? { tagline } : {}),
		...(details?.length ? { details } : {}),
		...(achievements.length ? { achievements } : {})
	};
	return Object.keys(look).length ? look : undefined;
}
