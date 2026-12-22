/**
 * What the word games on a clock share when each player is on their own device (core/party): the
 * room keeps the clock, any device may say it saw it run out, and a yes or no vote.
 */
import { clockLeft, type RoundClock } from './table.ts';

/** How far a device's clock may run ahead of the server's when it says time is up. */
const GRACE = 1000;

/** Whether a running clock is out, give or take a device's own clock. */
export const isOut = (clock: RoundClock, now: number): boolean =>
	clock.since !== undefined && clockLeft(clock, now + GRACE) === 0;

/** How many said yes. */
export const yesCount = (votes: readonly (boolean | null)[]): number =>
	votes.filter((v) => v === true).length;

/** How many have said yes or no. */
export const castCount = (votes: readonly (boolean | null)[]): number =>
	votes.filter((v) => v !== null).length;
