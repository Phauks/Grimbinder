/**
 * Slow games by text (plan M198; Trevor, 2026-12-25, "Build all seven steps"): a day lasts one to
 * three days, and everyone plays when they have a moment. The Storyteller's device says so with
 * the table (`PublicGameState.slow`), and the room keeps such a game far longer than one played
 * in an evening.
 */
import type { RoomState } from './room.ts';

/** How many days one day or night of the game may last. */
export const SLOW_DAYS = [1, 2, 3] as const;

export interface SlowGame {
	days: (typeof SLOW_DAYS)[number];
	/** A night, at most: the Storyteller goes on once every answer is in (slow-stage.ts). */
	nights: (typeof SLOW_DAYS)[number];
	/**
	 * The Storyteller lets the players choose someone watching to run the game once they have been
	 * away for days (room-stand-in.ts); the room keeps the grimoire for that.
	 */
	standIn?: true;
}

/** A stored or sent slow game, or undefined for one played at the usual pace. */
export function parseSlowGame(raw: unknown): SlowGame | undefined {
	const { days, nights, standIn } = (raw ?? {}) as Partial<Record<keyof SlowGame, unknown>>;
	const day = SLOW_DAYS.find((d) => d === days);
	const night = SLOW_DAYS.find((d) => d === nights);
	return day && night && { days: day, nights: night, ...(standIn === true ? { standIn } : {}) };
}

/** What a player is told, and agrees to, before a slow game (Trevor, 2026-12-25). */
export interface SlowTerms {
	/** Its messages are kept until a week after it ends (slow-chat.ts). */
	slow?: true;
	/** Someone else may get the whole grimoire and run it (room-stand-in.ts). */
	standIn?: true;
}

export function slowTerms(game: { readonly slow?: SlowGame } | undefined): SlowTerms {
	if (!game?.slow) return {};
	return { slow: true, ...(game.slow.standIn && { standIn: true }) };
}

/** Whether `kept` covers all of `terms`. */
export const agreesToSlow = (
	terms: SlowTerms,
	kept: Partial<Record<keyof SlowTerms, unknown>> | undefined
): boolean => (!terms.slow || kept?.slow === true) && (!terms.standIn || kept?.standIn === true);

const HOUR_MS = 60 * 60 * 1000;
/** A room is deleted after this long with no connections or messages. */
const IDLE_MS = 24 * HOUR_MS;
/** One playing a slow game: a holiday for everyone at once doesn't end it. */
const SLOW_IDLE_MS = 14 * 24 * HOUR_MS;
/** Once a slow game is over: time for its players to come back and see how it ended. */
const SLOW_OVER_IDLE_MS = 7 * 24 * HOUR_MS;

/** How long this room is kept after it last heard from anyone. */
export function roomIdleMs(room: Pick<RoomState, 'gameId' | 'public' | 'ended'>): number {
	if (!parseSlowGame(room.public?.slow)) return IDLE_MS;
	return room.ended?.gameId === room.gameId ? SLOW_OVER_IDLE_MS : SLOW_IDLE_MS;
}
