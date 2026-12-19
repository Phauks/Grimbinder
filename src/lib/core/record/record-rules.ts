/**
 * Who is recorded in a room's call (recording, hidden on test builds; design:
 * https://claude.ai/artifact/25n6EwDJzSQS6aK4qLBRkM, Trevor picked A on 2026-12-18: the server
 * records voices from the call). The Storyteller turns recording on for the game; each person
 * opts in for their own voice. Like transcription, a stretch of speech is only ever played to
 * the people who heard it live (transcribe-rules.ts `lineReaders`, `readersOfLine`).
 */
import type { VoiceMember, VoiceState } from '../sync/room-voice.ts';
import { heardSpeakers, type InCall } from '../transcribe/transcribe-rules.ts';

export interface RecordState {
	/** The Storyteller turned recording on. */
	on: boolean;
	/** People who agreed to have their own voice recorded. */
	optedIn: string[];
	/** The recording this game writes to, made the first time recording is turned on. */
	recording?: { id: string; startedAt: number };
}

export function newRecordState(): RecordState {
	return { on: false, optedIn: [] };
}

/**
 * The Storyteller's switch. Turning it on starts a recording, or carries on the game's own one
 * if it was on before; `id` and `now` name a new one.
 */
export function switchRecording(
	state: RecordState,
	on: boolean,
	id: string,
	now: number
): RecordState {
	if (state.on === on) return state;
	if (!on) return { ...state, on: false };
	return { ...state, on: true, recording: state.recording ?? { id, startedAt: now } };
}

/** The people whose microphones are recorded now: on, opted in, sending audio and heard. */
export function recordedSpeakers(
	state: RecordState | undefined,
	voice: VoiceState,
	members: readonly VoiceMember[],
	inCall: readonly InCall[]
): string[] {
	if (!state?.on) return [];
	return heardSpeakers(state.optedIn, voice, members, inCall);
}
