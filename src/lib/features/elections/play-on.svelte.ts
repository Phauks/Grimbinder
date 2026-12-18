/**
 * How this device last chose to play an election game (Trevor, 2026-12-18: "If everyone had
 * their own computer the one phone doesn't make sense. Design for multiple options"): on each
 * player's own device, the room holding the hidden cards, or on this one passed round.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

export type PlayOn = 'own' | 'shared';
const KEY = 'grim-games:election-play-on:v1';

class PlayOnChoice {
	#value = $state<PlayOn>(readStored(KEY) === 'shared' ? 'shared' : 'own');

	get value(): PlayOn {
		return this.#value;
	}

	set(value: PlayOn): void {
		this.#value = value;
		writeStored(KEY, value);
	}
}

export const playOn = new PlayOnChoice();
