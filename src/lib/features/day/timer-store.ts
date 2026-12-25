import { parseSharedTimer, type SharedDayTimer } from '#lib/core/rules/day/day-timer.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

/**
 * The day timer and Back to town as they stand, kept on the Storyteller's device so a reload,
 * an app update or a phone closing the app never loses a running day (2026-12-23). One of each:
 * the day being played.
 */
const TIMER_KEY = 'grim-games:day-timer:v1';
const TOWN_KEY = 'grim-games:day-town:v1';
const NOMINATIONS_KEY = 'grim-games:day-nominations:v1';

/** A timer last touched longer ago than this is from another sitting, so the day starts afresh. */
const KEPT_FOR_MS = 12 * 60 * 60 * 1000;

export interface KeptTimer {
	/** The game and day it is for (`LiveDayTimer.newDay`). */
	day: string;
	timer: SharedDayTimer;
	/** Its length was changed by hand. */
	adjusted: boolean;
	/** When it was last touched. */
	at: number;
}

export function keepTimer(kept: KeptTimer | undefined): void {
	writeStored(TIMER_KEY, kept);
}

/** The timer kept for `day`, or undefined for another day's, an old one or a damaged record. */
export function keptTimer(day: string, now: number): KeptTimer | undefined {
	const raw = readStored<Partial<KeptTimer>>(TIMER_KEY);
	const timer = parseSharedTimer(raw?.timer);
	if (!timer || raw?.day !== day || typeof raw.at !== 'number') return undefined;
	if (now - raw.at > KEPT_FOR_MS) return undefined;
	return { day, timer, adjusted: raw.adjusted === true, at: raw.at };
}

/** A day of a game: the one called Back to town, or whose nominations are open. */
export interface TownDay {
	gameId: string;
	number: number;
}

export function keepTown(town: TownDay): TownDay {
	writeStored(TOWN_KEY, town);
	return town;
}

export const keptTown = () => keptDay(TOWN_KEY);

/** The day whose nominations the Storyteller opened, kept as Back to town is. */
export function keepNominations(day: TownDay): TownDay {
	writeStored(NOMINATIONS_KEY, day);
	return day;
}

export const keptNominations = () => keptDay(NOMINATIONS_KEY);

function keptDay(key: string): TownDay | undefined {
	const raw = readStored<Partial<TownDay>>(key);
	return typeof raw?.gameId === 'string' && typeof raw.number === 'number'
		? { gameId: raw.gameId, number: raw.number }
		: undefined;
}
