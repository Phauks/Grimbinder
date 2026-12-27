/**
 * A recording as stored: one folder per recording, each
 * recorded line of speech an Opus file (webm.ts) whose metadata names who said it, when, and
 * the people who heard all of it live. Only those people (and the speaker) can play it back, and the whole
 * recording is deleted `RECORDING_DAYS` after it started.
 */

/** How long a recording is kept (Trevor, 2026-12-22: "available for like a month"). */
export const RECORDING_DAYS = 30;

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

/** A clip of someone's own camera (camera-clips.ts): filmed only in Town by day, so anyone may see it. */
export interface RecordedClip {
	speaker: string;
	startedAt: number;
	endedAt: number;
}

/** One person's view of a recording: the lines they may play and the clips, oldest first. */
export interface RecordingListing {
	id: string;
	startedAt: number;
	/** Display names by speaker, as the room knew them. */
	names: Record<string, string>;
	lines: Omit<RecordedLine, 'readers'>[];
	clips: RecordedClip[];
	/** The Storyteller's listing, and the owner's once it opens, say whether a timeline was added. */
	timeline?: boolean;
	/** The listing is the owner's (the Pro member whose plan recorded the game). */
	owner?: boolean;
	/** When the game ended; from then on the owner's listing holds everything (`all`). */
	endedAt?: number;
	/** Everything recorded, every room and night talk too: the owner's after Game over. */
	all?: boolean;
	/** The recording's size in bytes, for the owner's 15 GB (record-rules.ts). */
	bytes?: number;
	/** The asker was in it, by key or sign-in, so has a part of their own to delete. */
	yours?: boolean;
}

/** Who a listen key belongs to, and the names the room knew (`people.json`). */
export interface RecordingPeople {
	/** SHA-256 of each listen key, hex, to the person it was given to. */
	keys: Record<string, string>;
	names: Record<string, string>;
	startedAt: number;
	/**
	 * The account of the Pro member whose plan records the game: signed in as it, they get
	 * everything once the game ends (Trevor, 2026-12-22: "access to all"), whether or not they
	 * were in the call. Kept on the server; no listing names it.
	 */
	ownerAccount?: string;
	/**
	 * The room recording it (its Durable Object id), so an admin taking a reported recording down
	 * stops a game still writing to it. Kept on the server; no listing names it.
	 */
	room?: string;
	/**
	 * When a key holds only part of the game, by its hash: a Storyteller who handed the game over
	 * keeps what they heard until then, and the next one has only what came after (4.12).
	 */
	spans?: Record<string, KeySpan>;
}

/** The part of the game a key holds: from `from`, until `until`. */
export interface KeySpan {
	from?: number;
	until?: number;
}

/** Whether a moment of the game falls in a key's part of it. */
export const inSpan = (span: KeySpan | undefined, at: number) =>
	(span?.from === undefined || at >= span.from) && (span?.until === undefined || at < span.until);

/** When the game ended (`{ endedAt }`), written by the room at Game over. */
export const endedKey = (id: string) => `rec/${id}/ended.json`;

/** Whether `account` may have everything: it is the owner's and the game has ended. */
export function opensAll(
	people: RecordingPeople,
	account: string | undefined,
	endedAt: number | undefined
) {
	return isOwner(people, account) && endedAt !== undefined;
}

export const isOwner = (people: RecordingPeople, account: string | undefined) =>
	!!people.ownerAccount && people.ownerAccount === account;

export const lineKey = (id: string, lineId: string) => `rec/${id}/lines/${lineId}.webm`;
export const peopleKey = (id: string) => `rec/${id}/people.json`;
export const timelineKey = (id: string) => `rec/${id}/timeline.json`;
/** One of a Pro member's own recordings, as their Recordings page lists it on any device. */
export interface OwnedRecording {
	id: string;
	startedAt: number;
}

/**
 * The owner's index: an empty file for each recording a Pro member owns, written when it starts
 * and deleted by the same 30-day rule as the recording, so their space adds up without a search.
 */
const OWNED = 'owned/';
export const ownedPrefix = (owner: string) => `${OWNED}${encodeURIComponent(owner)}/`;
export const ownedKey = (owner: string, id: string) => `${ownedPrefix(owner)}${id}`;
/** Every recording's index file starts with this. */
export const EVERY_OWNED = OWNED;
/** Whose recording an index file is for, and which; undefined for another key. */
export function ownedOf(key: string): { owner: string; id: string } | undefined {
	const [, owner, id] = /^owned\/([^/]+)\/([^/]+)$/.exec(key) ?? [];
	return owner && id ? { owner: decodeURIComponent(owner), id } : undefined;
}
/**
 * The index of who was recorded: an empty file for each key a signed-in person held in a
 * recording they said yes in, by the key's hash. It lets them find and delete what was recorded
 * of them on any device, and goes with their account. Only the server reads it: no listing,
 * download or owner learns who has an account.
 */
export const recordedPrefix = (account: string) => `recorded/${encodeURIComponent(account)}/`;
export const recordedKey = (account: string, id: string, hash: string) =>
	`${recordedPrefix(account)}${id}/${hash}`;
/**
 * What each person agreed to, when and with which wording (record-rules.ts Consent), kept with
 * the recording and deleted with it (consent wording, section 4.6). No route serves it.
 */
export const consentsKey = (id: string) => `rec/${id}/consents.json`;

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

/**
 * The lines `who` may play, oldest first, without who else heard them: those in their key's part
 * of the game (`span`), or every line when `all` (the owner after Game over, opensAll).
 */
export function playableBy(
	lines: readonly RecordedLine[],
	who: string | undefined,
	all = false,
	span?: KeySpan
) {
	return lines
		.filter((line) => all || (!!who && mayPlay(line, who) && inSpan(span, line.startedAt)))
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
