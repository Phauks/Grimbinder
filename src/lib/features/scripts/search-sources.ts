/**
 * Search's sources: the Workshop, and each connector in the Library (`library-connectors.svelte.ts`
 * remembers those), any of them on or off, searched together and listed in one table with a Source
 * column (Trevor, 2026-10-18). Whether the Workshop is on is remembered on the device.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

const SOURCES_KEY = 'grim-games:scripts:sources';
const WORKSHOP = 'workshop';

/** Whether the Workshop's scripts are searched: as left last time, else on. */
export function storedWorkshop(): boolean {
	const stored = readStored(SOURCES_KEY);
	return !Array.isArray(stored) || stored.includes(WORKSHOP);
}

export function keepWorkshop(on: boolean): void {
	// Storage blocked: the choice lasts for this visit.
	writeStored(SOURCES_KEY, on ? [WORKSHOP] : []);
}
