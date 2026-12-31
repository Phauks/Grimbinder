/**
 * How often a game being played goes to the account. It is sent whole each time, so one whose
 * script holds its pictures, up to 2 MB, goes less often: sent every few seconds it would use
 * hundreds of MB in an evening.
 */
import type { GameId } from '#lib/core/model/types.ts';

/** A long game with a script that links to its pictures is smaller than this. */
export const LARGE_GAME = 500_000;
export const LARGE_EVERY_MS = 2 * 60_000;

export class GamePace {
	/** When each large game was last sent. */
	readonly #sent = new Map<GameId, number>();

	sent(gameId: GameId, size: number, now: number): void {
		if (size > LARGE_GAME) this.#sent.set(gameId, now);
		else this.#sent.delete(gameId);
	}

	/** How long until the game may be sent again, in ms; 0 when it may go now. */
	wait(gameId: GameId, now: number): number {
		const sent = this.#sent.get(gameId);
		return sent === undefined ? 0 : Math.max(0, sent + LARGE_EVERY_MS - now);
	}
}
