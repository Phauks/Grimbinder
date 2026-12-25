/**
 * What the spectators of an ended game guessed (plan M174), saved on the Storyteller's device
 * beside that game as players' feedback is (game-feedback.svelte.ts): the room forgets them with
 * the next game, and this copy stays until the game is deleted. It follows the Storyteller's
 * account as part of the game (`KEPT_BESIDE`).
 */
import type { GameId } from '#lib/core/model/index.ts';
import type { HostView } from '#lib/core/sync/room-protocol.ts';
import { parseGuessResults, type GuessResult } from '#lib/core/sync/room-guesses.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = (gameId: GameId) => `grim-games:spectator-guesses:v1:${gameId}`;

/** Bumped on every save, so an open section reads again. */
let saves = $state(0);

export const spectatorGuesses = {
	read(gameId: GameId): GuessResult[] {
		void saves;
		return readParsed(KEY(gameId), parseGuessResults);
	},
	save(gameId: GameId, guessed: readonly GuessResult[]): void {
		if (JSON.stringify(this.read(gameId)) === JSON.stringify(guessed)) return;
		if (writeStored(KEY(gameId), guessed)) saves += 1;
	},
	/** From the Storyteller's view of the room, saved with the game that ended. */
	receive({ guessed, guessedGameId }: HostView): void {
		if (guessed && guessedGameId) this.save(guessedGameId as GameId, guessed);
	},
	forget(gameId: GameId): void {
		writeStored(KEY(gameId), undefined);
		saves += 1;
	}
};
