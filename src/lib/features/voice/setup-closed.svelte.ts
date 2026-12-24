/**
 * The room whose call this device's owner chose to stay out of for now: they closed the voice and
 * video set-up without saying they are old enough. It opened again on every screen and every small
 * change in the call (a player's report, 2026-12-24), so in that room it now waits until they open
 * it, with their microphone or camera button or from the Call view. Another room asks once too.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:call-setup-closed:v1';

let closedIn = $state.raw(readStored(KEY));

export const setupClosed = {
	in: (code: string | undefined): boolean => code !== undefined && closedIn === code,
	close(code: string | undefined): void {
		closedIn = code;
		// Private browsing or full storage: it lasts until the page closes.
		writeStored(KEY, code);
	}
};
