/**
 * The script a room sent this device, once it has. Apart from reading it (`room-script.svelte.ts`),
 * so the code form on Home and Join game doesn't load the scripts kept on the device.
 */
import type { LoadedScript } from '#lib/core/data/index.ts';

let followed = $state.raw<{ code: string; script: LoadedScript }>();

/** Set by `followRoomScript` alone. */
export const followedScript = {
	set(code: string, script: LoadedScript): void {
		followed = { code, script };
	}
};

/**
 * The script room `code` sent this phone, once it has (plan J1, Trevor 2026-10-22): a join
 * screen shows nothing from the device, such as the last script used, until then.
 */
export function roomScript(code: string | undefined): LoadedScript | undefined {
	return code && followed?.code === code ? followed.script : undefined;
}

/**
 * Stops showing room `code`'s script on its join screen: this device is out of the room (closed,
 * or the Storyteller removed it), so the game closes on it (Trevor, 2026-10-31: "we should
 * actually kick them out of the game").
 */
export function unfollowRoom(code: string): void {
	if (followed?.code === code) followed = undefined;
}

/**
 * `followRoomScript`, loaded with the first room joined: only a device in a room reads its script.
 */
export const followScript: (typeof import('./room-script.svelte.ts'))['followRoomScript'] = async (
	...sent
) => (await import('./room-script.svelte.ts')).followRoomScript(...sent);
