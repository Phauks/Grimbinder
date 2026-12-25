/**
 * What the unlock cards (UnlockShow.svelte, in the root layout) have to look at: a game that has
 * just ended on this device, which may have earned something, or an animation someone tries out.
 * Apart from them, so that a page loads their code only when there is one.
 */
import type { UnlockMotion } from '#lib/core/achievements/unlock-motions.ts';
import type { GameId } from '#lib/core/model/types.ts';

export interface UnlockCue {
	/** The game that ended. */
	ended?: GameId;
	/** The animation to try, with a made-up achievement. */
	tried?: UnlockMotion;
}

let cue = $state.raw<UnlockCue>();

export const unlocks = {
	/** The newest cue; none until there is one. */
	get cue(): UnlockCue | undefined {
		return cue;
	},
	/** A game ended on this device, and its record can be read. */
	gameEnded(gameId: GameId): void {
		cue = { ended: gameId };
	},
	/** Plays an animation, as the Achievements page does when one is chosen. */
	tryOut(motion: UnlockMotion): void {
		cue = { tried: motion };
	}
};
