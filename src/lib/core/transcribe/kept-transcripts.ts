/**
 * The transcript lines a device keeps after a game, when the Storyteller chose to keep them
 * (Trevor, 2026-12-18: "allow as a setting since I cannot decide"). Each device keeps only the
 * lines it heard live, by game, with the names as they were then; our server keeps none. When
 * the choice is off, the device forgets that game's lines.
 *
 * Stored records carry a format version and are never migrated: another version reads as none.
 */
import type { TranscriptLine } from './transcriber.ts';

export const KEPT_TRANSCRIPTS_VERSION = 1;
/** The most games a device keeps lines for; the oldest goes first. */
export const KEPT_GAMES = 20;
/** The most lines kept for one game; the oldest go first. */
export const KEPT_LINES = 500;

export interface KeptGame {
	/** When lines were last kept for it (ms since 1970). */
	at: number;
	lines: TranscriptLine[];
	/** Speakers' names when their lines were kept, by speaker id. */
	names: Record<string, string>;
}

export interface KeptTranscripts {
	version: typeof KEPT_TRANSCRIPTS_VERSION;
	games: Record<string, KeptGame>;
}

export function noKeptTranscripts(): KeptTranscripts {
	return { version: KEPT_TRANSCRIPTS_VERSION, games: {} };
}

const isText = (v: unknown, max = 4000): v is string => typeof v === 'string' && v.length <= max;
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function lineOf(raw: unknown): TranscriptLine | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const l = raw as Record<string, unknown>;
	if (!isText(l.id, 64) || !isText(l.speaker, 64) || !isText(l.text) || !isText(l.model, 64))
		return undefined;
	if (!isTime(l.startedAt) || !isTime(l.endedAt) || !isTime(l.heardAt)) return undefined;
	const { id, speaker, text, model, startedAt, endedAt, heardAt } = l;
	return { id, speaker, text, model, startedAt, endedAt, heardAt };
}

function namesOf(raw: unknown): Record<string, string> {
	const names: Record<string, string> = {};
	if (!raw || typeof raw !== 'object') return names;
	for (const [id, name] of Object.entries(raw)) if (isText(name, 64)) names[id] = name;
	return names;
}

/** What a device stored, or none when it is missing, damaged or in another format. */
export function parseKeptTranscripts(raw: unknown): KeptTranscripts {
	const kept = noKeptTranscripts();
	if (!raw || typeof raw !== 'object') return kept;
	const r = raw as { version?: unknown; games?: unknown };
	if (r.version !== KEPT_TRANSCRIPTS_VERSION || !r.games || typeof r.games !== 'object')
		return kept;
	for (const [game, value] of Object.entries(r.games)) {
		const g = value as { at?: unknown; lines?: unknown; names?: unknown } | null;
		if (!g || !isTime(g.at) || !Array.isArray(g.lines)) continue;
		const lines = g.lines.map(lineOf).filter((l): l is TranscriptLine => Boolean(l));
		kept.games[game] = { at: g.at, lines: lines.slice(-KEPT_LINES), names: namesOf(g.names) };
	}
	return kept;
}

/**
 * `kept` with `lines` added to `game` (a line already kept stays once), names updated, and the
 * oldest lines and games let go past the limits.
 */
export function keepLines(
	kept: KeptTranscripts,
	game: string,
	lines: readonly TranscriptLine[],
	names: Readonly<Record<string, string>>,
	now: number
): KeptTranscripts {
	const before = kept.games[game];
	const seen = new Set(before?.lines.map((l) => l.id));
	const added = lines.filter((l) => !seen.has(l.id));
	const all = [...(before?.lines ?? []), ...added].sort((a, b) => a.startedAt - b.startedAt);
	const speakers = new Set(all.map((l) => l.speaker));
	const keptNames = { ...before?.names };
	for (const [id, name] of Object.entries(names)) if (speakers.has(id)) keptNames[id] = name;
	const games = {
		...kept.games,
		[game]: { at: now, lines: all.slice(-KEPT_LINES), names: keptNames }
	};
	const newest = Object.entries(games)
		.sort(([, a], [, b]) => b.at - a.at)
		.slice(0, KEPT_GAMES);
	return { version: KEPT_TRANSCRIPTS_VERSION, games: Object.fromEntries(newest) };
}

/** `kept` without `game`'s lines. */
export function forgetGame(kept: KeptTranscripts, game: string): KeptTranscripts {
	if (!(game in kept.games)) return kept;
	const games = { ...kept.games };
	delete games[game];
	return { version: KEPT_TRANSCRIPTS_VERSION, games };
}
