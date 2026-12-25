/**
 * The day clock both one night games share: any length the host sets (Trevor, 2026-12-18:
 * "Clock for these games should be any amount of time deemed okay"), none at 0. It keeps the
 * time left and since when it has run, so a reload shows the same time.
 */
import { runningClock, stoppedClock, type RoundClock } from '../word-games/table.ts';

/** The longest clock a host can set: 99 minutes 59 seconds, what its two fields hold. */
export const MAX_CLOCK_SECONDS = 99 * 60 + 59;

/** A game's clock from its setup's seconds, or none for 0. */
export function dayClock(seconds: number | undefined): RoundClock | undefined {
	const s = Math.min(MAX_CLOCK_SECONDS, Math.max(0, Math.floor(seconds ?? 0)));
	return s ? { left: s * 1000 } : undefined;
}

/** The game with its clock started or stopped at `now`; a game with no clock as it was. */
export function withClock<G extends { clock?: RoundClock }>(game: G, run: boolean, now: number): G {
	if (!game.clock) return game;
	return { ...game, clock: run ? runningClock(game.clock, now) : stoppedClock(game.clock, now) };
}
