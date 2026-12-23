/**
 * A recording's timeline: what happened in the game and when, for playback beside the voices
 * (privacy review, 2026-12-23: "the game's timeline: who sat where, by name, the characters,
 * and what happened when. It leaves out the Storyteller's notes."). Built on the Storyteller's
 * device from the game's log by an allow-list: each kept event keeps only the fields named
 * here, so a note, a night's written info, or anything a new command adds stays out until
 * someone adds it on purpose. The server takes only a timeline this would build again
 * unchanged (`isTimeline`).
 */
import type { DayEntry } from '../model/types.ts';

export const TIMELINE_FORMAT = 2;

/** One moment of the game: when, the command, and the events kept from it. */
export interface TimelineEntry {
	at: number;
	command: string;
	events: Record<string, unknown>[];
}

export interface Timeline {
	format: typeof TIMELINE_FORMAT;
	entries: TimelineEntry[];
}

type Fields = readonly string[];

/** The events kept, by type, and the fields each keeps. Nothing else gets in. */
const EVENT_FIELDS: Record<string, Fields> = {
	GameCreated: ['createdAt', 'seatIds'],
	SeatAdded: ['seatId', 'position', 'playerName'],
	SeatRemoved: ['seatId'],
	SeatRenamed: ['seatId', 'playerName'],
	SeatsSwapped: ['seatA', 'seatB'],
	SeatingReordered: ['seating'],
	CharacterAssigned: ['seatId', 'characterId', 'alignment'],
	CharacterCleared: ['seatId'],
	AlignmentSet: ['seatId', 'alignment'],
	DeathSet: ['seatId', 'dead', 'cause'],
	DeathCauseSet: ['seatId', 'cause'],
	SeatReincarnated: ['seatId'],
	GhostVoteSpent: ['seatId'],
	GhostVoteRestored: ['seatId'],
	DayStarted: ['at'],
	DayEntryAdded: ['entry'],
	DayEntryReplaced: ['entry'],
	DayEntryRemoved: ['entryId']
};

/** The day's entries kept, by kind, and their fields: no written text of any kind. */
const ENTRY_FIELDS: Partial<Record<DayEntry['kind'], Fields>> = {
	nomination: ['kind', 'entryId', 'nominator', 'nominee', 'votes'],
	execution: ['kind', 'entryId', 'seatId', 'died'],
	'execution-failed': ['kind', 'entryId', 'seatId'],
	exile: ['kind', 'entryId', 'seatId', 'died'],
	'storyteller-nomination': ['kind', 'entryId', 'nominator'],
	'storyteller-execution': ['kind', 'entryId'],
	'seat-vote': ['kind', 'entryId', 'seatId'],
	// A night step or day ability: who used which character on whom, never what was written.
	ability: ['kind', 'entryId', 'seatId', 'characterId', 'on'],
	info: ['kind', 'entryId', 'seatId', 'characterId']
};
const VOTE_FIELDS: Fields = ['voters', 'ghostVotes', 'tokens', 'count', 'needed'];

/** Commands kept for themselves, with no event: the day and night turning. */
const PHASES = new Set(['Dusk', 'NewDay']);

function pick(value: unknown, fields: Fields): Record<string, unknown> | undefined {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
	const from = value as Record<string, unknown>;
	const kept: Record<string, unknown> = {};
	for (const field of fields) if (from[field] !== undefined) kept[field] = from[field];
	return kept;
}

function keptEntry(entry: unknown): Record<string, unknown> | undefined {
	const kind = (entry as { kind?: unknown } | null)?.kind;
	const fields = typeof kind === 'string' ? ENTRY_FIELDS[kind as DayEntry['kind']] : undefined;
	const kept = fields && pick(entry, fields);
	if (kept && kept.votes !== undefined) kept.votes = pick(kept.votes, VOTE_FIELDS);
	return kept;
}

function keptEvent(event: unknown): Record<string, unknown> | undefined {
	const type = (event as { type?: unknown } | null)?.type;
	const fields = typeof type === 'string' ? EVENT_FIELDS[type] : undefined;
	if (!fields) return undefined;
	const kept = { type, ...pick(event, fields) };
	if ('entry' in kept) {
		const entry = keptEntry(kept.entry);
		if (!entry) return undefined;
		kept.entry = entry;
	}
	return kept;
}

/**
 * The timeline of the log's applied entries (pass only those: what was undone stays out).
 * An entry with nothing kept is left out, unless it turned the day or night.
 */
export function buildTimeline(
	entries: readonly { at: unknown; command: unknown; events: unknown }[]
): Timeline {
	const kept: TimelineEntry[] = [];
	for (const entry of entries) {
		if (typeof entry.at !== 'number' || typeof entry.command !== 'string') continue;
		const events = (Array.isArray(entry.events) ? entry.events : [])
			.map(keptEvent)
			.filter((event) => event !== undefined);
		if (events.length || PHASES.has(entry.command))
			kept.push({ at: entry.at, command: entry.command, events });
	}
	return { format: TIMELINE_FORMAT, entries: kept };
}

/** Whether `value` is a timeline exactly as `buildTimeline` makes one: the server's check. */
export function isTimeline(value: unknown): value is Timeline {
	const timeline = value as Timeline | null;
	if (timeline?.format !== TIMELINE_FORMAT || !Array.isArray(timeline.entries)) return false;
	if (Object.keys(timeline).length !== 2) return false;
	const again = buildTimeline(timeline.entries);
	return JSON.stringify(again) === JSON.stringify(timeline);
}
