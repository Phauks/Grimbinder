/**
 * Where a night or day began in the game's history, for going back to it with the board as it
 * was then (Trevor, 2026-12-22).
 */
import type { LogEntry } from '#lib/core/engine/index.ts';
import { daysAfter } from '#lib/core/rules/dawns.ts';
import { phaseDays, type PlayedPhase } from '#lib/core/rules/game-phase.ts';
import type { StageStarts } from './history.ts';

/**
 * How many of the applied `entries` to keep: a day's from just after its New day and what that
 * dawn moved, a night's from when this device saw it begin. Undefined where the device never
 * saw the night begin (another one ran it), so the board can't be put back.
 */
export function phaseStart(
	entries: readonly LogEntry[],
	phase: PlayedPhase,
	starts: StageStarts,
	dayFirst: boolean
): number | undefined {
	const target = phaseDays(phase, dayFirst);
	let days = 0;
	/** Just after the entry that last brought the days begun to `target`. */
	let from = target === 0 ? 0 : undefined;
	entries.forEach((entry, i) => {
		const before = days;
		for (const event of entry.events) days = daysAfter(days, event);
		if (days === target && before !== target) from = i + 1;
	});
	if (from === undefined) return undefined;
	if (phase.kind === 'day') {
		while (entries[from]?.command === 'AdvanceCounters') from++;
		return from;
	}
	const begun = phase.number === 1 ? starts.game : starts.nights[phase.number];
	if (begun === undefined) return undefined;
	const first = entries.findIndex((entry, i) => i >= from! && entry.at >= begun);
	return first < 0 ? entries.length : first;
}
