/**
 * Who is transcribed and who reads each line (transcription spike, design:
 * https://claude.ai/artifact/KeqpeeMEXyex3uJ39H2LgW). The Storyteller turns transcription on
 * for the game; each person opts in for their own voice, and nobody else's words are touched.
 * A line goes only to the people who heard it live, by the call's own rule (`receives`), so a
 * night call or a day room never leaks.
 */
import { receives, type VoiceMember, type VoiceState } from '../sync/room-voice.ts';

export interface TranscribeState {
	/** The Storyteller turned transcription on for this game. */
	on: boolean;
	/** People who opted in for their own voice (member ids, or the Storyteller's). */
	optedIn: string[];
	/** Names a model should spell right, from the Storyteller (transcriber.ts `Hints`). */
	vocabulary: string[];
	/**
	 * Each device keeps the lines it heard with the game after it ends; otherwise it forgets them
	 * (Trevor, 2026-12-18: "allow as a setting since I cannot decide"). The Storyteller's choice
	 * for the table, shown to everyone before they opt in. Off unless turned on.
	 */
	kept: boolean;
}

export function newTranscribeState(): TranscribeState {
	return { on: false, optedIn: [], vocabulary: [], kept: false };
}

/** `who` opts in or out for their own voice; unchanged when already so. */
export function optIn<S extends { optedIn: string[] }>(state: S, who: string, on: boolean): S {
	const has = state.optedIn.includes(who);
	if (has === on) return state;
	return {
		...state,
		optedIn: on ? [...state.optedIn, who] : state.optedIn.filter((id) => id !== who)
	};
}

/** Someone in the call: who they are and whether they send a microphone. */
export interface InCall {
	speaker: string;
	audio: boolean;
}

/**
 * The people whose microphones are transcribed now: transcription is on, they opted in, they
 * send audio, and at least one other person in the call hears them. Nobody hears anyone at
 * night outside the Storyteller's call, so nothing is transcribed then.
 */
export function transcribedSpeakers(
	state: TranscribeState | undefined,
	voice: VoiceState,
	members: readonly VoiceMember[],
	inCall: readonly InCall[]
): string[] {
	if (!state?.on) return [];
	return heardSpeakers(state.optedIn, voice, members, inCall);
}

/**
 * Of the people who opted in, those who send audio now and are heard by at least one other
 * person in the call: whose microphones are worth streaming (also recording, core/record).
 */
export function heardSpeakers(
	optedIn: readonly string[],
	voice: VoiceState,
	members: readonly VoiceMember[],
	inCall: readonly InCall[]
): string[] {
	return inCall
		.filter(({ speaker, audio }) => audio && optedIn.includes(speaker))
		.filter(({ speaker }) =>
			inCall.some((other) => receives(voice, members, other.speaker, speaker, 'audio'))
		)
		.map(({ speaker }) => speaker);
}

/** The readers of what `speaker` says now: everyone in `listeners` who hears it, and the speaker. */
export function lineReaders(
	voice: VoiceState,
	members: readonly VoiceMember[],
	speaker: string,
	listeners: readonly string[]
): string[] {
	return listeners.filter(
		(listener) => listener === speaker || receives(voice, members, listener, speaker, 'audio')
	);
}

/**
 * A line's readers: only those who heard it from start to end. Someone who walked into the
 * room halfway through doesn't get the whole line, and someone who left doesn't either.
 */
export function readersOfLine(atStart: readonly string[], atEnd: readonly string[]): string[] {
	return atStart.filter((reader) => atEnd.includes(reader));
}
