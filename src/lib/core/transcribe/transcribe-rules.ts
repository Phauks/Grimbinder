/**
 * Whose voice is captioned and who reads each line (design:
 * https://claude.ai/artifact/KeqpeeMEXyex3uJ39H2LgW). Everyone chooses for themselves (Trevor,
 * 2026-12-22: "enabled per user"): to read captions, and to have their own voice captioned.
 * There is no switch for the table. A line goes only to the people who heard it live, by the
 * call's own rule (`receives`), so a night call or a day room never leaks.
 */
import { receives, type MediaKind, type VoiceMember, type VoiceState } from '../sync/room-voice.ts';

export interface TranscribeState {
	/** People who read captions (member ids, or the Storyteller's). */
	reading: string[];
	/** People who opted in for their own voice (member ids, or the Storyteller's). */
	optedIn: string[];
	/** The game's names a model should spell right, from the Storyteller's app (`Hints`). */
	vocabulary: string[];
	/**
	 * Each device keeps the lines it heard with the game after it ends; otherwise it forgets them
	 * (Trevor, 2026-12-18: "allow as a setting since I cannot decide"). The Storyteller's choice
	 * for the table, shown to everyone before they opt in. Off unless turned on.
	 */
	kept: boolean;
}

export function newTranscribeState(): TranscribeState {
	return { reading: [], optedIn: [], vocabulary: [], kept: false };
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

/** `who` starts or stops reading captions; unchanged when already so. */
export function readCaptions(state: TranscribeState, who: string, on: boolean): TranscribeState {
	const reading = listed(state.reading, who, on);
	return reading === state.reading ? state : { ...state, reading };
}

/** Someone in the call: who they are and whether they send a microphone. */
export interface InCall {
	speaker: string;
	audio: boolean;
}

/**
 * The people whose microphones are transcribed now: they opted in, they send audio, and at
 * least one other person in the call hears them and reads captions. With nobody reading,
 * nothing is sent to a model or paid for. Nobody hears anyone at night outside the
 * Storyteller's call, so nothing is transcribed then.
 */
export function transcribedSpeakers(
	state: TranscribeState | undefined,
	voice: VoiceState,
	members: readonly VoiceMember[],
	inCall: readonly InCall[]
): string[] {
	if (!state) return [];
	const readers = inCall.filter(({ speaker }) => state.reading.includes(speaker));
	return heardSpeakers(state.optedIn, voice, members, inCall, readers);
}

/**
 * The people whose own devices may send their lines: they opted in, they send audio, and anyone
 * else in the call reads captions. Not only while a reader hears them: their device would then
 * learn when someone does, such as the Storyteller at night. A line nobody who reads hears is
 * dropped before any model (`lineReaders`).
 */
export function ownSpeakers(state: TranscribeState, inCall: readonly InCall[]): string[] {
	const reads = (who: string) => state.reading.includes(who);
	return inCall
		.filter(({ speaker, audio }) => audio && state.optedIn.includes(speaker))
		.filter((me) => inCall.some((other) => other.speaker !== me.speaker && reads(other.speaker)))
		.map(({ speaker }) => speaker);
}

/**
 * Of the people who opted in, those who send audio now and are heard by at least one other of
 * the `listeners`, everyone in the call unless given: whose microphones are worth streaming
 * (also recording, core/record).
 */
export function heardSpeakers(
	optedIn: readonly string[],
	voice: VoiceState,
	members: readonly VoiceMember[],
	inCall: readonly InCall[],
	listeners: readonly InCall[] = inCall
): string[] {
	return inCall
		.filter(({ speaker, audio }) => audio && optedIn.includes(speaker))
		.filter(({ speaker }) =>
			listeners.some((other) => receives(voice, members, other.speaker, speaker, 'audio'))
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
