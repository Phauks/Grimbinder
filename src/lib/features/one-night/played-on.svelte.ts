/**
 * How each game that can be played on each player's own device was last played here (Trevor, 2026-12-18: "If everyone had
 * their own computer the one phone doesn't make sense. Design for multiple options"), so its
 * screen opens the same way next time. A stored value this build doesn't offer reads as one
 * phone.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';
import type { OneNightTitle } from './roles.ts';

/** The games whose own-device play is built. */
export type PlayedOnGame =
	| OneNightTitle
	| 'fake-artist'
	| 'heads-up'
	| 'imposter'
	| 'sounds-fishy'
	| 'spyfall'
	| 'undercover'
	| 'insider'
	| 'werewords';

/** One phone passed round, each player's own device, or online. */
export const PLAYED_ON = ['phone', 'devices', 'online'] as const;
export type PlayedOn = (typeof PLAYED_ON)[number];
/** The ways built so far; the rest are listed, switched off. */
export const PLAYED_ON_BUILT: readonly PlayedOn[] = ['phone', 'devices'];

const key = (game: PlayedOnGame) => `grim-games:${game}-played-on:v1`;

class PlayedOnChoice {
	#values = $state<Partial<Record<PlayedOnGame, PlayedOn>>>({});

	get(game: PlayedOnGame): PlayedOn {
		const value = this.#values[game] ?? readStored(key(game));
		return PLAYED_ON_BUILT.includes(value as PlayedOn) ? (value as PlayedOn) : 'phone';
	}

	set(game: PlayedOnGame, value: PlayedOn): void {
		this.#values = { ...this.#values, [game]: value };
		writeStored(key(game), value);
	}
}

export const playedOn = new PlayedOnChoice();
