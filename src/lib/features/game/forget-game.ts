import type { GameId } from '#lib/core/model/index.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { gameStore } from '#lib/features/game/game-store.ts';
import { closeSlowRoom } from '#lib/features/room/close-slow-room.ts';
import { gameFeedback } from '#lib/features/room/game-feedback.svelte.ts';
import { spectatorGuesses } from '#lib/features/room/spectator-guesses.svelte.ts';
import { forgetAccountFeedback } from '#lib/features/room/feedback-sync.svelte.ts';
import { clearBackground } from '#lib/features/board/backgrounds.ts';
import { seatLayouts } from '#lib/features/board/device-notes.ts';
import { endedGames } from '#lib/features/board/game-progress.ts';

/** Removes a saved game from this device, with the notes kept beside it. */
export async function forgetGame(gameId: GameId): Promise<void> {
	await gameStore().delete(gameId);
	closeSlowRoom(gameId);
	seatLayouts.forget(gameId);
	endedGames.reopen(gameId);
	gameFeedback.forget(gameId);
	spectatorGuesses.forget(gameId);
	forgetAccountFeedback(gameId);
	gameSettings.forget(gameId);
	// Without IndexedDB there is none to remove.
	await clearBackground({ gameId }).catch(() => {});
}
