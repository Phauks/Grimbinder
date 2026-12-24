/**
 * Playing a recording back (recording.ts listing): how long it is kept, where each line falls
 * in the game, and which camera clip shows the person talking at a moment.
 */
import { RECORDING_DAYS, type RecordedClip, type RecordingListing } from './recording.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How much a Pro member's recordings may hold at a time, apart from Pro's 5 GB for the Workshop
 * (Trevor, 2026-12-22: "the 5gb would be for workshop"; 15 GB is the paid plan's pick).
 */
export const PRO_RECORDING_BYTES = 15_000_000_000;

/** A Pro member's recordings fill their space: a new recording waits until they delete one. */
export const spaceFull = (used: number) => used >= PRO_RECORDING_BYTES;

/** Whole days until a recording started at `startedAt` is deleted, rounded up; 0 when due. */
export function daysLeft(startedAt: number, now: number): number {
	return Math.max(0, Math.ceil((startedAt + RECORDING_DAYS * DAY_MS - now) / DAY_MS));
}

/** "m:ss", or "h:mm:ss" from an hour: how far into the recording a moment is. */
export function sinceStart(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = String(total % 60).padStart(2, '0');
	return hours
		? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
		: `${minutes}:${seconds}`;
}

/** How long the recording runs: from its start to the end of its last line or clip. */
export function lengthOf(listing: RecordingListing): number {
	const ends = [...listing.lines, ...listing.clips].map((item) => item.endedAt);
	return Math.max(0, ...ends.map((end) => end - listing.startedAt));
}

/**
 * The clip of `speaker`'s camera showing them at `at`, and how far into it that is; none when
 * their camera wasn't filmed then. A clip begins as they start talking, so a line that starts
 * just before its clip (the half second it takes to start filming) still finds it.
 */
export function clipAt(
	clips: readonly RecordedClip[],
	speaker: string,
	at: number
): { clip: RecordedClip; offset: number } | undefined {
	const SLACK_MS = 1_000;
	const clip = clips.find(
		(c) => c.speaker === speaker && at >= c.startedAt - SLACK_MS && at <= c.endedAt
	);
	return clip && { clip, offset: Math.max(0, at - clip.startedAt) };
}

/** The total size of the recordings an owner keeps, against what their plan allows. */
export function storageUsed(listings: readonly (RecordingListing | undefined)[]): number {
	return listings.reduce((sum, listing) => sum + (listing?.owner ? (listing.bytes ?? 0) : 0), 0);
}

/**
 * What every key a device holds for one recording may play, as one listing: a Storyteller who
 * handed over holds two (kept.ts). None when no key had an answer.
 */
export function mergeListings(listings: readonly RecordingListing[]): RecordingListing | undefined {
	const [first, ...rest] = listings;
	if (!first) return undefined;
	if (!rest.length) return first;
	const byStart = <T extends { startedAt: number }>(a: T, b: T) => a.startedAt - b.startedAt;
	const lines = new Map(listings.flatMap((l) => l.lines.map((line) => [line.id, line] as const)));
	const clips = new Map(
		listings.flatMap((l) =>
			l.clips.map((clip) => [`${clip.speaker}/${clip.startedAt}`, clip] as const)
		)
	);
	const owners = listings.filter((l) => l.owner);
	return {
		...first,
		names: Object.assign({}, ...listings.map((l) => l.names)),
		lines: [...lines.values()].sort(byStart),
		clips: [...clips.values()].sort(byStart),
		timeline: listings.some((l) => l.timeline) || undefined,
		owner: owners.length > 0 || undefined,
		all: listings.some((l) => l.all) || undefined,
		endedAt: listings.find((l) => l.endedAt !== undefined)?.endedAt,
		bytes: owners[0]?.bytes
	};
}
