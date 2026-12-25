import { shownFlags } from '#lib/core/profile/flags.ts';
import type { ProfileLook } from '#lib/core/profile/look.ts';
import { avatarPicture } from './avatar-picture.svelte.ts';
import { playerSettings } from './player-settings.svelte.ts';

/** How the Profile on this device looks: the player's own avatar, in their laurel. */
export const ownLook = (): Pick<ProfileLook, 'avatar' | 'picture' | 'frame' | 'flags'> => ({
	avatar: playerSettings.current.avatar,
	picture: avatarPicture.url,
	frame: playerSettings.current.frame,
	flags: shownFlags(playerSettings.current.flags)
});
