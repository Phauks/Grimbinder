import { describe, expect, it } from 'vitest';
import type { LogEntry } from '#lib/core/engine/index.ts';
import { phaseStart } from './phase-start.ts';

const entry = (command: string, at: number, ...events: object[]) =>
	({ command, at, events }) as unknown as LogEntry;
const dawn = (at: number) => entry('NewDay', at, { type: 'DayStarted', at });
const other = (at: number, command = 'AddReminder') => entry(command, at, { type: 'Other' });

/** Setup, Night 1 at 10, Day 1 at 20, Night 2 at 30, Day 2 at 40. */
const log = [
	other(5),
	other(12),
	dawn(20),
	other(20, 'AdvanceCounters'),
	other(25),
	other(31),
	dawn(40),
	other(45)
];
const starts = { game: 10, nights: { 2: 30 } };
const at = (kind: 'night' | 'day', number: number, s: typeof starts = starts, entries = log) =>
	phaseStart(entries, { kind, number }, s as Parameters<typeof phaseStart>[2], false);

describe('phaseStart', () => {
	it('keeps the log up to where each night or day began', () => {
		expect(at('night', 1)).toBe(1);
		// After the dawn and the counters it moved.
		expect(at('day', 1)).toBe(4);
		expect(at('night', 2)).toBe(5);
		expect(at('day', 2)).toBe(7);
	});

	it('is unknown for a night this device never saw begin, and a day not played', () => {
		expect(at('night', 2, { game: 10, nights: {} } as unknown as typeof starts)).toBeUndefined();
		expect(at('day', 3)).toBeUndefined();
	});

	it('takes the latest time a day began, once the game went back', () => {
		const back = entry('GoToDay', 50, { type: 'DayReopened', days: 1, phase: 'day' });
		expect(at('day', 1, starts, [...log, back, other(55)])).toBe(9);
	});
});
