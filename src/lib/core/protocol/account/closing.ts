/**
 * An account or a group that an admin deleted is closed at once and erased later, so that any
 * admin can undo it until then (Trevor, 2026-12-27). Someone deleting their own waits for nothing.
 */
import type { ActReason } from '#lib/core/protocol/admin/act-protocol.ts';

export const CLOSED_DAYS = 7;
/** When the nightly job runs that erases them, in UTC: `crons` in wrangler.jsonc. */
export const ERASED_AT = { hour: 4, minute: 17 };

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Closing {
	at: number;
	/** The night it is erased. */
	until: number;
	/** The admin's account. */
	by: string;
	rule?: ActReason;
}

/** The first night at least `CLOSED_DAYS` after `now`, so what people are told is when it goes. */
export function erasedAt(now: number): number {
	const least = now + CLOSED_DAYS * DAY_MS;
	const night = new Date(least).setUTCHours(ERASED_AT.hour, ERASED_AT.minute, 0, 0);
	return night >= least ? night : night + DAY_MS;
}
