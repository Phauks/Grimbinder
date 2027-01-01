/**
 * A Storyteller who runs a game with others no longer keeps it without what they wrote to
 * themselves (plan M237), also when this device was closed as it was taken off.
 */
import { withoutOthersNotes } from '#lib/core/engine/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { gameStore } from '#lib/features/game/game-store.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';

/** Takes them off the game, for the Storyteller `me`: as it is `open` here, or as it is saved. */
export async function dropOthersNotes(
	gameId: GameId,
	me: string,
	open: OpenGame | undefined
): Promise<void> {
	if (open?.game.gameId === gameId) return open.replace(withoutOthersNotes(open.session.log, me));
	const saved = await gameStore().load(gameId);
	if (saved) await gameStore().save({ ...saved, log: withoutOthersNotes(saved.log, me) });
}
