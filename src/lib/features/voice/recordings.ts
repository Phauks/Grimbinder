/**
 * A call's recording on this device (test builds only; worker/record/routes.ts). The device
 * remembers each recording's listen key it was given in the call, for playing back only the
 * lines it heard live, and sends it in a header, never in the address.
 */
import { keep, parseKept, type KeptRecording } from '#lib/core/record/kept.ts';
import { LISTEN_KEY_HEADER } from '#lib/core/record/recording.ts';
import type { RecordingListing } from '#lib/core/record/recording.ts';
import type { VoiceRecording } from '#lib/core/sync/room-voice-protocol.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const STORE_KEY = 'grim-games:recordings:v1';

/** The recordings this device can still play back, newest first. */
export function keptRecordings(): KeptRecording[] {
	return readParsed(STORE_KEY, (raw) => parseKept(raw, Date.now()));
}

/** Remembers a recording this device was given a key for. */
export function rememberRecording(recording: { id: string; key: string }): void {
	const list = keptRecordings();
	if (list.some((kept) => kept.id === recording.id && kept.key === recording.key)) return;
	writeStored(STORE_KEY, keep(list, recording, Date.now()));
}

function ask(
	kept: { id: string; key: string },
	path = '',
	init: RequestInit = {}
): Promise<Response> {
	return fetchWithTimeout(`/api/recordings/${kept.id}${path}`, {
		...init,
		timeoutMs: SLOW_FETCH_TIMEOUT_MS,
		headers: { ...init.headers, [LISTEN_KEY_HEADER]: kept.key }
	});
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
	const { available, on, me, camera, speakers, cameras, recording } = said;
	if (recording) rememberRecording(recording);
	return { available, on, me, camera, speakers, cameras, ...(recording && { recording }) };
}

/** The Storyteller adds the game's timeline (its log) to the recording; false when refused. */
export async function saveTimeline(
	kept: { id: string; key: string },
	timeline: unknown
): Promise<boolean> {
	const response = await ask(kept, '/timeline', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(timeline)
	});
	return response.ok;
}

/** What this device's key may play of a recording; none when it is gone or the key unknown. */
export async function listRecording(kept: KeptRecording): Promise<RecordingListing | undefined> {
	try {
		const response = await ask(kept);
		return response.ok ? ((await response.json()) as RecordingListing) : undefined;
	} catch {
		return undefined;
	}
}

/**
 * One line's sound or one clip of a camera, as a page address to play it from (the key goes in
 * a header, so it can't be the file's own address); none when it can't be had. Free it with
 * `URL.revokeObjectURL` once played.
 */
export async function recordedFile(kept: KeptRecording, path: string): Promise<string | undefined> {
	try {
		const response = await ask(kept, path);
		return response.ok ? URL.createObjectURL(await response.blob()) : undefined;
	} catch {
		return undefined;
	}
}

export const linePath = (lineId: string) => `/lines/${lineId}`;
export const clipPath = (speaker: string, startedAt: number) =>
	`/clips/${encodeURIComponent(speaker)}/${startedAt}`;

/** Takes this person's voice and camera out of the recording; how many files went, or none. */
export async function deleteMine(kept: KeptRecording): Promise<number | undefined> {
	try {
		const response = await ask(kept, '/voice', { method: 'DELETE' });
		return response.ok ? ((await response.json()) as { deleted: number }).deleted : undefined;
	} catch {
		return undefined;
	}
}
