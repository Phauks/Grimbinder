/**
 * What every word game's room reads out of the setup a host sends (core/party): where the words
 * come from, checked for shape, and stand-in names for however many players joined, so a game's
 * own `setupProblem` can check the rest.
 */
import { MAX_CLOCK_SECONDS } from '../one-night/day-clock.ts';

export interface WordSource {
	list: string;
	ownWords?: string[];
}

/** The list named and the host's own words; none when either isn't one. */
export function readSource(raw: unknown): (WordSource & { raw: Record<string, unknown> }) | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const setup = raw as Record<string, unknown>;
	const { list, ownWords } = setup;
	if (typeof list !== 'string') return null;
	if (ownWords === undefined) return { raw: setup, list };
	if (!Array.isArray(ownWords) || !ownWords.every((w) => typeof w === 'string')) return null;
	return { raw: setup, list, ownWords };
}

/** A clock's length off a device: whole seconds, within the longest a clock may run. */
export const isSeconds = (v: unknown): v is number =>
	Number.isInteger(v) && (v as number) > 0 && (v as number) <= MAX_CLOCK_SECONDS;

/** Different names for `seats` players. */
export const anyPlayers = (seats: number): string[] =>
	Array.from({ length: seats }, (_, seat) => String(seat + 1));
