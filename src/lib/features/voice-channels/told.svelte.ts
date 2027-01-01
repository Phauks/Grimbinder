/**
 * What this device has said once and needn't say again: here, who sees that someone is in a call,
 * or their game, said until they join one, or start one.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

export class Told {
	readonly #key: string;
	#done = $state(false);

	constructor(key: string) {
		this.#key = key;
		this.#done = readStored(key) === true;
	}
	get done(): boolean {
		return this.#done;
	}
	keep(): void {
		this.#done = true;
		writeStored(this.#key, true);
	}
}

/** A group's voice channels, and a Workshop item's call: not the same people. */
export const channelsTold = new Told('grim-games:voice-channels-told:v1');
export const channelGameTold = new Told('grim-games:channel-game-told:v1');
export const itemCallTold = new Told('grim-games:item-call-told:v1');
