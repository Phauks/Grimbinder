import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';

/** Also read by static/boot-failure.js, which can't import it. */
const KEY = 'grim-games:counts-off:v1';

/**
 * Whether this device sends the anonymous counts (counts.ts): on until turned off in Settings,
 * Data (Trevor, 2026-12-22: the privacy wording "plus an off switch"). Kept on this device alone.
 */
class CountsSwitch {
	#on = $state(readStoredText(KEY) !== 'off');

	get on(): boolean {
		return this.#on;
	}

	set(on: boolean): void {
		this.#on = on;
		writeStoredText(KEY, on ? undefined : 'off');
	}
}

export const countsSwitch = new CountsSwitch();
