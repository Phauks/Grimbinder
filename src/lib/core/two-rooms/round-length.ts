/**
 * A round's length as the host types it (Trevor, 2026-12-18: "Clock for these games should be
 * any amount of time deemed okay"): whole minutes, "3", or minutes and seconds, "2:30".
 */

/** The seconds typed, or none when it isn't a length. */
export function parseRoundLength(text: string): number | undefined {
	const match = /^\s*(\d{1,3})(?::([0-5]\d))?\s*$/.exec(text);
	if (!match) return undefined;
	return Number(match[1]) * 60 + Number(match[2] ?? 0);
}

/** A length as the field shows it, e.g. 2:30 or 3:00. */
export const roundLengthText = (seconds: number): string =>
	`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
