import type { GameId } from '#lib/core/model/types.ts';

/**
 * Games the account just put on this device, or took off it: a list of games reads itself
 * again (`count`), and a screen showing one of them opens it again (`of`).
 */
class ArrivedGames {
	#times = $state.raw<Record<GameId, number>>({});
	#count = $state(0);

	/** Goes up each time any game arrives. */
	get count(): number {
		return this.#count;
	}

	/** Goes up each time this game does. */
	of(gameId: GameId): number {
		return this.#times[gameId] ?? 0;
	}

	add(gameIds: readonly GameId[]): void {
		const times = { ...this.#times };
		for (const id of gameIds) times[id] = (times[id] ?? 0) + 1;
		this.#times = times;
		this.#count++;
	}
}

export const arrivedGames = new ArrivedGames();
