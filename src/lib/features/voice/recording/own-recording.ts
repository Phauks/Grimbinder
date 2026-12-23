import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';

/** What one of this person's two Record switches changes. */
export interface OwnRecordingChange {
	voice?: boolean;
	camera?: boolean;
}

/**
 * Turns one of this person's own Record switches (record-rules.ts chooseOwn). Turning one on
 * first asks that they are 18 or over (Trevor, 2026-12-22, picked "18 or over"); a no leaves
 * both as they were (`false`). Turning one off never asks, and the room stops it at once.
 */
export async function chooseOwnRecording(
	call: VoiceCall,
	change: OwnRecordingChange
): Promise<boolean> {
	const { me, camera } = call.recording;
	const voice = change.voice ?? me;
	const cam = change.camera ?? camera;
	const turningOn = (voice && !me) || (cam && !camera);
	const adult = turningOn ? await ensureAdult('recording') : me || camera;
	if (turningOn && !adult) return false;
	call.control({ type: 'voice-record-me', voice, camera: cam, adult });
	return true;
}

/** The face mark's words for what is recorded of someone, or None while nothing is. */
export function recordedOf(
	call: VoiceCall | undefined,
	speaker: string | undefined
): 'voice' | 'camera' | 'both' | undefined {
	if (!call?.recording.on || !speaker) return undefined;
	const voice = call.recording.speakers.includes(speaker);
	const camera = call.recording.cameras.includes(speaker);
	return voice && camera ? 'both' : voice ? 'voice' : camera ? 'camera' : undefined;
}
