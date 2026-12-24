/**
 * A call's recording on this device (test builds only; worker/record/routes.ts). The device
 * remembers each recording's listen key it was given in the call, for playing back only the
 * lines it heard live, and sends it in a header, never in the address.
 */
import {
	byRecording,
	keep,
	parseKept,
	type KeptKeys,
	type KeptRecording
} from '#lib/core/record/kept.ts';
import { mergeListings } from '#lib/core/record/playback.ts';
import type { Timeline } from '#lib/core/record/timeline.ts';
import { LISTEN_KEY_HEADER } from '#lib/core/record/recording.ts';
import type { OwnedRecording, RecordingListing } from '#lib/core/record/recording.ts';
import type { VoiceRecording } from '#lib/core/sync/room-voice-protocol.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const STORE_KEY = 'grim-games:recordings:v1';

function keptRecordings(): KeptRecording[] {
	return readParsed(STORE_KEY, (raw) => parseKept(raw, Date.now()));
}

/** Remembers a recording this device was given a key for. */
export function rememberRecording(recording: { id: string; key: string }): void {
	const list = keptRecordings();
	if (list.some((kept) => kept.id === recording.id && kept.key === recording.key)) return;
	writeStored(STORE_KEY, keep(list, recording, Date.now()));
}

/**
 * Asks about one recording with one key, in its header (never in the address); the key
 * `SIGNED_IN` sends none, for someone the server knows by their sign-in: the owner, or someone
 * recorded in it (recorded.ts).
 */
export function ask(
	kept: { id: string; key: string },
	path = '',
	init: RequestInit = {}
): Promise<Response> {
	return fetchWithTimeout(`/api/recordings/${kept.id}${path}`, {
		...init,
		timeoutMs: SLOW_FETCH_TIMEOUT_MS,
		headers: { ...init.headers, ...(kept.key && { [LISTEN_KEY_HEADER]: kept.key }) }
	});
}

/** In place of a listen key: the owner's sign-in alone (`ask`). */
export const SIGNED_IN = '';

/**
 * The recordings this device can play back, with those its signed-in person owns as a Pro member
 * or was recorded in that it holds no key for, newest first; those are asked about with the
 * sign-in alone.
 */
export async function recordingsHere(): Promise<KeptKeys[]> {
	const kept = keptKeys();
	let owned: OwnedRecording[] = [];
	try {
		const response = await fetchWithTimeout('/api/recordings/mine', {
			timeoutMs: SLOW_FETCH_TIMEOUT_MS
		});
		if (response.ok)
			owned = ((await response.json()) as { recordings: OwnedRecording[] }).recordings;
	} catch {
		// Offline: this device's own keys still list.
	}
	const known = new Set(kept.map((recording) => recording.id));
	const more = owned
		.filter((recording) => !known.has(recording.id))
		.map((recording) => ({ id: recording.id, keys: [SIGNED_IN], at: recording.startedAt }));
	return [...kept, ...more].sort((a, b) => b.at - a.at);
}

/** The owner deletes the whole recording, after Game over; how many files went, or none. */
export async function deleteRecording(id: string): Promise<number | undefined> {
	try {
		const response = await ask({ id, key: SIGNED_IN }, '', { method: 'DELETE' });
		return response.ok ? ((await response.json()) as { deleted: number }).deleted : undefined;
	} catch {
		return undefined;
	}
}

/** Recording before the room has said anything: not on, nobody recorded. */
export const noRecording = (): VoiceRecording => ({
	available: false,
	on: false,
	me: false,
	camera: false,
	speakers: [],
	cameras: []
});

/**
 * What the room says of recording, as the call keeps it; a listen key in it is remembered first,
 * so a list read when the call's `recording` changes already has it.
 */
export function heardRecording(said: VoiceRecording): VoiceRecording {
	const { available, on, me, camera, speakers, cameras, recording, full } = said;
	if (recording) rememberRecording(recording);
	return {
		available,
		on,
		me,
		camera,
		speakers,
		cameras,
		...(recording && { recording }),
		...(full && { full })
	};
}

/** The Storyteller adds the game's timeline (its log) to the recording; false when refused. */
export async function saveTimeline(
	kept: { id: string; key: string },
	timeline: Timeline
): Promise<boolean> {
	const response = await ask(kept, '/timeline', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(timeline)
	});
	return response.ok;
}

/** The recordings this device can play back, each with every key it holds, newest first. */
export const keptKeys = (): KeptKeys[] => byRecording(keptRecordings());

/**
 * What this device's keys may play of a recording, joined; 'gone' when the server answered
 * that it isn't there for any of them, none when it couldn't be asked (offline, say).
 */
export async function listRecording(
	kept: KeptKeys
): Promise<RecordingListing | 'gone' | undefined> {
	const answers = await Promise.all(
		kept.keys.map(async (key) => {
			try {
				const response = await ask({ id: kept.id, key });
				if (response.ok) return (await response.json()) as RecordingListing;
				return response.status === 404 ? ('gone' as const) : undefined;
			} catch {
				return undefined;
			}
		})
	);
	const listings = answers.filter((answer) => typeof answer === 'object');
	if (listings.length) return mergeListings(listings);
	return answers.every((answer) => answer === 'gone') ? 'gone' : undefined;
}

/**
 * One line's sound or one clip of a camera, as a page address to play it from (the key goes in
 * a header, so it can't be the file's own address), from the first key that may have it; none
 * when none can. Free it with `URL.revokeObjectURL` once played.
 */
export async function recordedFile(kept: KeptKeys, path: string): Promise<string | undefined> {
	for (const key of kept.keys) {
		try {
			const response = await ask({ id: kept.id, key }, path);
			if (response.ok) return URL.createObjectURL(await response.blob());
		} catch {
			// The next key, or none.
		}
	}
	return undefined;
}

export const linePath = (lineId: string) => `/lines/${lineId}`;
export const clipPath = (speaker: string, startedAt: number) =>
	`/clips/${encodeURIComponent(speaker)}/${startedAt}`;

/**
 * Takes this person's voice and camera out of the recording, with every key this device holds
 * for it, or their sign-in; how many files went, or none when none was heard.
 */
export async function deleteMine(kept: KeptKeys): Promise<number | undefined> {
	const counts = await Promise.all(
		kept.keys.map(async (key) => {
			try {
				const response = await ask({ id: kept.id, key }, '/voice', { method: 'DELETE' });
				return response.ok ? ((await response.json()) as { deleted: number }).deleted : undefined;
			} catch {
				return undefined;
			}
		})
	);
	const heard = counts.filter((count) => count !== undefined);
	return heard.length ? heard.reduce((sum, count) => sum + count, 0) : undefined;
}
