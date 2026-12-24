/**
 * The list of players-only towns (plan M55) apart from the towns themselves (`local-town`), as
 * every screen's last game asks for it, and only a device with one needs the rest.
 */
import { readStored, writeStored } from '#lib/ui/stored.ts';

/**
 * Where each players-only town came from, so Join game can list it and open it again (Trevor,
 * 2026-11-05: "they should also show up differently in the resume game area"): its script's
 * name, the edition or saved script to load, and when /play last showed it.
 */
export interface LocalTownVisit {
	key: string;
	name: string;
	edition?: string;
	scriptId?: string;
	at: number;
}

const VISITS_KEY = 'grim-games:play:towns';
/** Plenty for a phone; the oldest drop off. */
const MAX_VISITS = 30;

function parseVisits(raw: unknown): LocalTownVisit[] {
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((v): LocalTownVisit[] => {
		if (typeof v !== 'object' || v === null) return [];
		const { key, name, edition, scriptId, at } = v as Record<string, unknown>;
		if (typeof key !== 'string' || typeof name !== 'string' || typeof at !== 'number') return [];
		return [
			{
				key,
				name,
				at,
				...(typeof edition === 'string' ? { edition } : {}),
				...(typeof scriptId === 'string' ? { scriptId } : {})
			}
		];
	});
}

let visits = $state<LocalTownVisit[] | undefined>();

/** Every players-only town this phone has opened, newest first. */
export function localTownVisits(): LocalTownVisit[] {
	return visits ?? parseVisits(readStored(VISITS_KEY));
}

/** /play showed `visit.key`'s town: it moves to the top of Join game's list. */
export function recordLocalVisit(visit: LocalTownVisit): void {
	const rest = localTownVisits().filter((v) => v.key !== visit.key);
	visits = [visit, ...rest].slice(0, MAX_VISITS);
	writeStored(VISITS_KEY, visits);
}

/** Takes a removed town out of Join game's list. */
export function forgetLocalVisit(notesKey: string): void {
	visits = localTownVisits().filter((v) => v.key !== notesKey);
	writeStored(VISITS_KEY, visits);
}
