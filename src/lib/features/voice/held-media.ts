/**
 * This device's microphone and camera are held only while on, so an off one isn't said to be in
 * use and the camera's light goes off (Trevor, 2026-12-25: "My phone says microphone is in use
 * even when microphone has been turned off"). Turning one on opens it again. A camera runs on for
 * a moment first (spare-camera.ts).
 */
import type { ModerationView } from '#lib/core/sync/room-voice-moderation.ts';
import type { MediaKind } from '#lib/core/sync/room-voice.ts';
import { openTrack } from './call-media.ts';
import { callSettings } from './call-settings.svelte.ts';
import { SpareCamera } from './spare-camera.ts';

/** What it needs of the call (VoiceCall). */
interface Holder {
	local: MediaStream | undefined;
	readonly muted: Record<MediaKind, boolean>;
	readonly pro: boolean;
	readonly keeper: {
		deviceFor(kind: MediaKind): string | undefined;
		watchTracks(): void;
	};
}

const has = (call: Holder, kind: MediaKind) =>
	!!call.local?.getTracks().some((track) => track.kind === kind);

const spares = new WeakMap<Holder, SpareCamera>();
function spareOf(call: Holder): SpareCamera {
	const spare = spares.get(call) ?? new SpareCamera();
	spares.set(call, spare);
	return spare;
}

/** What a camera opened now is like: one opened otherwise can't stand in for it. */
function cameraLike(call: Holder): string {
	const { blur, centre } = callSettings.current;
	return JSON.stringify([call.keeper.deviceFor('video'), call.pro, blur, centre]);
}

function openOne(call: Holder, kind: MediaKind): Promise<MediaStreamTrack> {
	const open = () => openTrack(kind, call.keeper.deviceFor(kind), call.pro);
	return kind === 'video' ? spareOf(call).get(cameraLike(call), open) : open();
}

/** Lets go of one that isn't needed now; a camera while still in the call may be again soon. */
function letGo(call: Holder, track: MediaStreamTrack): void {
	if (track.kind === 'video' && call.local) spareOf(call).keep(track, cameraLike(call));
	else track.stop();
}

/**
 * Opens the microphone or camera, if it was let go of; whether it is held and still on once it
 * has started. Throws MediaOpenError.
 */
export async function holdMedia(call: Holder, kind: MediaKind): Promise<boolean> {
	if (!has(call, kind)) {
		const track = await openOne(call, kind);
		if (!track) return false;
		// Another press was given the same camera, and has it in the call already.
		const held = call.local?.getTracks().includes(track);
		// Turned off, left or opened by a second press while it was starting.
		if (call.muted[kind] || !call.local || has(call, kind)) {
			if (!held) letGo(call, track);
		} else {
			call.local = new MediaStream([...call.local.getTracks(), track]);
			call.keeper.watchTracks();
		}
	}
	return !call.muted[kind] && has(call, kind);
}

export function letGoOfMedia(call: Holder, kind: MediaKind): void {
	if (!has(call, kind)) return;
	const tracks = call.local!.getTracks();
	for (const track of tracks) if (track.kind === kind) letGo(call, track);
	call.local = new MediaStream(tracks.filter((track) => track.kind !== kind));
}

/** Out of the call: both stop at once. */
export function letGoOfAll(call: Holder): void {
	for (const track of call.local?.getTracks() ?? []) track.stop();
	call.local = undefined;
	spareOf(call).drop();
}

/**
 * Whether an off microphone is still held, as the voice must be back the moment it is wanted:
 * push to talk waits for the next press, and someone else's nomination for its end. `quieted`:
 * the room turned it off, so it turns it on again itself.
 */
export function keepsMic(moderation: ModerationView, voiceOn: boolean, quieted: boolean): boolean {
	if (moderation.muted || !voiceOn) return false;
	if (moderation.quiet) return quieted;
	return callSettings.current.talk === 'push';
}
