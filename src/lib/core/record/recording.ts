/**
 * A recording as stored (recording, hidden on test builds): one folder per recording, each
 * recorded line of speech an Opus file (webm.ts) whose metadata names who said it, when, and
 * the people who heard all of it live. Only those people (and the speaker) can play it back, and the whole
 * recording is deleted `RECORDING_DAYS` after it started.
 */

/** How long a recording is kept (Trevor, 2026-12-22: "available for like a month"). */
export const RECORDING_DAYS = 30;

/**
 * Room for a Pro member's recordings at one time, apart from Pro's Workshop space (coordinator,
 * 2026-12-22: 15 GB, one setting easy to change). A full room stops new recordings; nothing old
 * is removed to make space.
 */
export const PRO_RECORDING_BYTES = 15 * 1000 ** 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const HEX_64 = /^[0-9a-f]{64}$/;
const LINE_ID = /^[0-9a-f-]{36}$/;

/** A recording's id or a person's listen key: 32 random bytes as hex (randomHex). */
export const isRandomId = (value: unknown): value is string =>
	typeof value === 'string' && HEX_64.test(value);
export const isLineId = (value: unknown): value is string =>
	typeof value === 'string' && LINE_ID.test(value);

/** The header a listen key travels in: never the address, which worker logs keep. */
export const LISTEN_KEY_HEADER = 'X-Listen-Key';

export interface RecordedLine {
	id: string;
	speaker: string;
	startedAt: number;
	endedAt: number;
	/** Everyone who heard the whole line live, the speaker among them. */
	readers: string[];
}

/** One person's view of a recording: the lines they may play, oldest first. */
export interface RecordingListing {
	id: string;
	startedAt: number;
	/** Display names by speaker, as the room knew them. */
	names: Record<string, string>;
	lines: Omit<RecordedLine, 'readers'>[];
	/** The Storyteller's own listing says whether the game's timeline was added. */
	timeline?: boolean;
}

/** Who a listen key belongs to, and the names the room knew (`people.json`). */
export interface RecordingPeople {
	/** SHA-256 of each listen key, hex, to the person it was given to. */
	keys: Record<string, string>;
	names: Record<string, string>;
	startedAt: number;
}

export const lineKey = (id: string, lineId: string) => `rec/${id}/lines/${lineId}.webm`;
export const peopleKey = (id: string) => `rec/${id}/people.json`;
export const timelineKey = (id: string) => `rec/${id}/timeline.json`;

/** The line's facts as object metadata (strings only). */
export function lineMetadata(line: RecordedLine): Record<string, string> {
	return {
		speaker: line.speaker,
		startedAt: String(line.startedAt),
		endedAt: String(line.endedAt),
		readers: JSON.stringify(line.readers)
	};
}

/** Reads a line back from its object's name and metadata; none when anything is off. */
export function lineFromMetadata(
	key: string,
	meta: Record<string, string> | undefined
): RecordedLine | undefined {
	const id = /\/lines\/([0-9a-f-]{36})\.webm$/.exec(key)?.[1];
	if (!id || !meta) return undefined;
	const startedAt = Number(meta.startedAt);
	const endedAt = Number(meta.endedAt);
	let readers: unknown;
	try {
		readers = JSON.parse(meta.readers ?? '');
	} catch {
		return undefined;
	}
	if (!meta.speaker || !Number.isFinite(startedAt) || !Number.isFinite(endedAt)) return undefined;
	if (!Array.isArray(readers) || !readers.every((r) => typeof r === 'string')) return undefined;
	return { id, speaker: meta.speaker, startedAt, endedAt, readers: readers as string[] };
}

/** Whether `who` may play `line`: they heard it live, or said it. */
export function mayPlay(line: RecordedLine, who: string): boolean {
	return line.speaker === who || line.readers.includes(who);
}

/** The lines `who` may play, oldest first, without who else heard them. */
export function playableBy(lines: readonly RecordedLine[], who: string) {
	return lines
		.filter((line) => mayPlay(line, who))
		.sort((a, b) => a.startedAt - b.startedAt)
		.map(({ id, speaker, startedAt, endedAt }) => ({ id, speaker, startedAt, endedAt }));
}

/** Whether a recording started at `startedAt` has passed its keeping time at `now`. */
export function expired(startedAt: number, now: number): boolean {
	return now - startedAt > RECORDING_DAYS * DAY_MS;
}

/** SHA-256 of a listen key, hex: what the stored people file holds instead of the key. */
export async function keyHash(key: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 32 random bytes as hex: a recording id or a listen key. */
export function randomHex(): string {
	return [...crypto.getRandomValues(new Uint8Array(32))]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}
