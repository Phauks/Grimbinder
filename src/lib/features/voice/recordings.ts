/**
 * Playing back recordings on this device (test builds only; worker/record/routes.ts). The
 * device remembers each recording's listen key it was given in the call, and sends it in a
 * header, never in the address, to hear only the lines it heard live.
 */
import { keep, parseKept, type KeptRecording } from '#lib/core/record/kept.ts';
import { LISTEN_KEY_HEADER, type RecordingListing } from '#lib/core/record/recording.ts';
import type { VoiceRecording } from '#lib/core/sync/room-voice-protocol.ts';
import { fetchWithTimeout, SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const STORE_KEY = 'grim-games:recordings:v1';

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

/** What this device may play back; none when the recording is gone. */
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

export async function listRecording(kept: KeptRecording): Promise<RecordingListing | undefined> {
	const response = await ask(kept);
	return response.ok ? ((await response.json()) as RecordingListing) : undefined;
}

/** One line's audio, as an address the page can play; none when it may not be played. */
export async function lineAudio(kept: KeptRecording, lineId: string): Promise<string | undefined> {
	const response = await ask(kept, `/lines/${lineId}`);
	return response.ok ? URL.createObjectURL(await response.blob()) : undefined;
}

/** Takes every line this person said out of the recording; the number taken out. */
export async function deleteMyVoice(kept: KeptRecording): Promise<number | undefined> {
	const response = await ask(kept, '/voice', { method: 'DELETE' });
	return response.ok ? ((await response.json()) as { deleted: number }).deleted : undefined;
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
