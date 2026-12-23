/**
 * A players-only game's town on this phone (plan M55): the Grim tab and the Notes tab read the
 * same one, so a seat named on one shows on the other at once. One town per notebook key
 * (the script, or a saved script), kept in localStorage beside the guesses.
 */
import { gameRuleset } from '#lib/features/reference/game-words.svelte.ts';
import { isRuleType, joinsGame } from '#lib/core/data/ruleset/ports.ts';
import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
import {
	localPublicSeats,
	setVoteUsed,
	parseLocalTown,
	startingTown,
	keptSeatsTown,
	type LocalTown
} from '#lib/core/town/local-town.ts';
import type { Character, LoadedScript } from '#lib/core/data/index.ts';
import type { SavedScript } from '#lib/features/scripts/saved-scripts.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { removePads } from '#lib/ui/scratch/scratch-store.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { forgetGuesses } from './guesses.svelte.ts';
import { deleteNotebook } from './notebook-store.svelte.ts';
import { scriptKey } from './notebook.ts';
import { forgetPlayerReminders } from './player-reminders.ts';
import { forgetSeatNotes } from './seat-notes.svelte.ts';

const storeKey = (key: string) => `grim-games:play:town:${key}`;

/**
 * The notebook key /play keeps a script's notes and players-only town under, with no room:
 * official editions by id, saved scripts by their library id.
 */
export function localNotesKey(script: LoadedScript, saved: SavedScript | undefined): string {
	return !script.edition && saved && saved.scriptId !== 'unsaved'
		? `saved:${saved.scriptId}`
		: scriptKey(script);
}

/** The towns changed since they were read, so every reader follows them. */
const changed: Record<string, LocalTown> = $state({});

/** Where a players-only game's guesses, reminders and seat notes are kept. */
export const localGuessKey = (notesKey: string) => `local:${notesKey}`;

/** The town this phone keeps for `notesKey`, or none before the player opened or changed it. */
export function keptLocalTown(notesKey: string): LocalTown | undefined {
	if (changed[notesKey]) return changed[notesKey];
	const stored = readStored(storeKey(notesKey));
	return stored === undefined ? undefined : parseLocalTown(stored);
}

/**
 * The town as the Grim tab shows it: the kept one, or seven empty seats to start (also for a
 * town an older build kept with None).
 */
export function localTown(notesKey: string): LocalTown {
	const kept = keptLocalTown(notesKey);
	return kept?.seats.length ? kept : startingTown();
}

export function saveLocalTown(notesKey: string, town: LocalTown): void {
	changed[notesKey] = town;
	writeStored(storeKey(notesKey), town);
}

/** A dead seat's ghost vote spent, or given back: the board's tap on its dead badge. */
export function toggleGhostVote(notesKey: string, seatId: string): void {
	const town = localTown(notesKey);
	const seat = town.seats.find((s) => s.id === seatId);
	if (seat?.dead) saveLocalTown(notesKey, setVoteUsed(town, seatId, !seat.voteUsed));
}

/**
 * A players-only game's seat picker (Trevor, 2026-11-10): the script's characters, then every
 * other official Traveller, since a Traveller can join any game; with Off-script characters on
 * (2026-11-16), every other official character too. Never a Fabled or Loric, which no player is.
 */
export function localPickable(
	script: readonly Character[],
	official: readonly Character[],
	offScript: boolean
): Character[] {
	const ruleset = gameRuleset();
	const others = official.filter(
		(c) =>
			!script.some((s) => s.id === c.id) &&
			(joinsGame(ruleset, c.type) || (offScript && !isRuleType(ruleset, c.type)))
	);
	return [...script, ...others];
}

/** Whether the dead keep a vote in the game on screen (none in Werewolf). */
const deadVote = (): boolean => gameRuleset().death.vote !== 'none';

export const localSeats = (notesKey: string): PublicSeat[] =>
	localPublicSeats(localTown(notesKey), deadVote());

/**
 * The seats of a town this phone keeps, for Notes: none while /play only shows a script, so
 * reading one adds no seats to its notes until a players-only game starts or a seat changes.
 */
export const keptLocalSeats = (notesKey: string): PublicSeat[] => {
	const kept = keptLocalTown(notesKey);
	return kept ? localPublicSeats(kept, deadVote()) : [];
};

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

/**
 * A new players-only game on `notesKey`'s script: a clear board of seven empty seats, with the
 * last game's guesses, reminders and seat notes taken off (Trevor, 2026-11-10: a new game on
 * the same script kept the old board). The Notes tab's notes and scratch pads go too ("they
 * are usually associated with actions in a game"). With `keepSeats` (Trevor, 2026-12-13) the
 * seats, names and places of `keepSeats` stay for the new game.
 */
export async function startLocalTown(notesKey: string, keepSeats?: LocalTown): Promise<void> {
	const kept = localGuessKey(notesKey);
	forgetGuesses(kept);
	forgetPlayerReminders(kept);
	forgetSeatNotes(kept);
	saveLocalTown(notesKey, keepSeats ? keptSeatsTown(keepSeats) : startingTown());
	for (const result of await Promise.allSettled([
		deleteNotebook(notesKey),
		removePads(`player:${notesKey}`)
	]))
		if (result.status === 'rejected') reportError(result.reason, { area: 'play', notify: false });
}

/**
 * The town the last players-only game on this phone was played in, for New game's Keep seats:
 * the newest one Join game lists, when it has a named seat.
 */
export function lastLocalTown(): LocalTown | undefined {
	for (const visit of localTownVisits()) {
		const town = keptLocalTown(visit.key);
		if (!town?.seats.length) continue;
		return town.seats.some((s) => s.name) ? town : undefined;
	}
	return undefined;
}

/** Opened from New game or Join game: /play turns to its Grim tab, where the town is. */
let grimRequested = false;
export const openOnGrim = {
	request(): void {
		grimRequested = true;
	},
	/** Whether /play should open on Grim, which this answers once. */
	take(): boolean {
		const asked = grimRequested;
		grimRequested = false;
		return asked;
	}
};

/** Removes a players-only town from this phone: its seats and its place in Join game's list. */
export function forgetLocalTown(notesKey: string): void {
	delete changed[notesKey];
	writeStored(storeKey(notesKey), undefined);
	visits = localTownVisits().filter((v) => v.key !== notesKey);
	writeStored(VISITS_KEY, visits);
}
