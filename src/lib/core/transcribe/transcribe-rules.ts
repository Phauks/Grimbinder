/**
 * Whose voice is written down, and who heard it. Everyone chooses for themselves (Trevor,
 * 2026-12-22: "enabled per user"): to read captions, which is between them and their device, and
 * to have their own voice captioned, which every device in the call is told. There is no switch
 * for the table. A device writes captions only of the voices the call sends it
 * (features/voice/captions), and a recorded line is only for the people who heard it live, by the
 * call's own rule (`receives`), so a night call or a day room never leaks.
 */
import { receives, type MediaKind, type VoiceMember, type VoiceState } from '../sync/room-voice.ts';

export interface TranscribeState {
	/** People who opted in for their own voice (member ids, or the Storyteller's). */
	optedIn: string[];
	/**
	 * Each device keeps the lines it heard with the game after it ends; otherwise it forgets them
	 * (Trevor, 2026-12-18: "allow as a setting since I cannot decide"). The Storyteller's choice
	 * for the table, shown to everyone before they opt in. Off unless turned on.
	 */
	kept: boolean;
}

export function newTranscribeState(): TranscribeState {
	return { optedIn: [], kept: false };
}

/** `ids` with `who` in it or not; the same list when already so. */
function listed(ids: string[], who: string, on: boolean): string[] {
	if (ids.includes(who) === on) return ids;
	return on ? [...ids, who] : ids.filter((id) => id !== who);
}

/** `who` opts in or out for their own voice; unchanged when already so. */
export function optIn<S extends { optedIn: string[] }>(state: S, who: string, on: boolean): S {
	const optedIn = listed(state.optedIn, who, on);
	return optedIn === state.optedIn ? state : { ...state, optedIn };
}

/** Someone in the call: who they are and whether they send a microphone. */
export interface InCall {
	speaker: string;
	audio: boolean;
}

/**
 * Of the people who opted in, those who send audio now and are heard by at least one other
 * person in the call: whose microphones are worth recording (core/record).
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

/**
 * The readers of what `speaker` says now: everyone in `listeners` who hears it, and the speaker.
 * What someone signs is read by whoever sees them instead (`kind` video), for sign language
 * translation when a model is good enough (https://claude.ai/artifact/Qeqd3GLuGc978e42Fgji6H).
 */
export function lineReaders(
	voice: VoiceState,
	members: readonly VoiceMember[],
	speaker: string,
	listeners: readonly string[],
	kind: MediaKind = 'audio'
): string[] {
	return listeners.filter(
		(listener) => listener === speaker || receives(voice, members, listener, speaker, kind)
	);
}

/**
 * A line's readers: only those who heard it from start to end. Someone who walked into the
 * room halfway through doesn't get the whole line, and someone who left doesn't either.
 */
export function readersOfLine(atStart: readonly string[], atEnd: readonly string[]): string[] {
	return atStart.filter((reader) => atEnd.includes(reader));
}
