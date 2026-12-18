/**
 * How each One Night game was last played on this device (Trevor, 2026-12-18: "If everyone had
 * their own computer the one phone doesn't make sense. Design for multiple options"), so its
 * screen opens the same way next time. A stored value this build doesn't offer reads as one
 * phone.
 */
import type { TableGame } from '#lib/features/modes/game-choice.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

/** One phone passed round, each player's own device, or online. */
export const PLAYED_ON = ['phone', 'devices', 'online'] as const;
export type PlayedOn = (typeof PLAYED_ON)[number];
/** The ways built so far; the rest are listed, switched off. */
export const PLAYED_ON_BUILT: readonly PlayedOn[] = ['phone', 'devices'];

const key = (game: TableGame) => `grim-games:${game}-played-on:v1`;

class PlayedOnChoice {
	#values = $state<Partial<Record<TableGame, PlayedOn>>>({});

	get(game: TableGame): PlayedOn {
		const value = this.#values[game] ?? readStored(key(game));
		return PLAYED_ON_BUILT.includes(value as PlayedOn) ? (value as PlayedOn) : 'phone';
	}

	set(game: TableGame, value: PlayedOn): void {
		this.#values = { ...this.#values, [game]: value };
		writeStored(key(game), value);
	}
}

export const playedOn = new PlayedOnChoice();
