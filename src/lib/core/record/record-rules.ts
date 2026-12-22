/**
 * Who is recorded in a room's call (recording, hidden on test builds; design:
 * https://claude.ai/artifact/25n6EwDJzSQS6aK4qLBRkM, Trevor picked A on 2026-12-18: the server
 * records voices from the call). The Storyteller turns recording on for the game; each person
 * opts in for their own voice. Like transcription, a stretch of speech is only ever played to
 * the people who heard it live (transcribe-rules.ts `lineReaders`, `readersOfLine`).
 */
import type { VoiceMember, VoiceState } from '../sync/room-voice.ts';
import { heardSpeakers, type InCall } from '../transcribe/transcribe-rules.ts';

/**
 * The consent wording a yes was given to (GDPR thread, /mnt/project-files/online-play/
 * recording/consent-wording.md): kept with each yes, so we can show what was agreed to.
 */
export const CONSENT_WORDING = '2026-12-22';

/** One person's own choice, as given: kept with the recording and deleted with it. */
export interface Consent {
	speaker: string;
	voice: boolean;
	camera: boolean;
	/** They said they are 18 or over (asked the first time a switch is turned on). */
	adult: boolean;
	at: number;
	wording: string;
}

export interface RecordState {
	/** The Storyteller turned recording on. */
	on: boolean;
	/** People who agreed to have their own voice recorded. */
	optedIn: string[];
	/** People who agreed to have their own camera recorded (on their own device). */
	cameras: string[];
	/** Every choice made this game, oldest first. */
	consents: Consent[];
	/**
	 * The recording this game writes to, made the first time recording is turned on; `owner` is
	 * the paying member's account id at that moment (room-pro.ts proPayer), kept on the server.
	 */
	recording?: { id: string; startedAt: number; owner?: string };
	/** When the game ended (Game over or the room closing): the owner's download opens then. */
	endedAt?: number;
}

export function newRecordState(): RecordState {
	return { on: false, optedIn: [], cameras: [], consents: [] };
}

/** What one person agrees to: their voice, their camera, and that they are 18 or over. */
export interface OwnChoice {
	voice: boolean;
	camera: boolean;
	adult: boolean;
}

/**
 * One person's own switches. Nothing of them is recorded without a yes that says they are 18 or
 * over; a no always lands. Every choice is kept as given (`consents`).
 */
export function chooseOwn(
	state: RecordState,
	speaker: string,
	choice: OwnChoice,
	now: number
): RecordState {
	const yes = choice.adult;
	const voice = yes && choice.voice;
	const camera = yes && choice.camera;
	const without = (list: string[]) => list.filter((s) => s !== speaker);
	return {
		...state,
		optedIn: voice ? [...without(state.optedIn), speaker] : without(state.optedIn),
		cameras: camera ? [...without(state.cameras), speaker] : without(state.cameras),
		consents: [
			...state.consents,
			{ speaker, voice, camera, adult: choice.adult, at: now, wording: CONSENT_WORDING }
		]
	};
}

/**
 * A new game in the room: recording is off and nobody's yes carries over (consent wording,
 * section 4.1: "Never remember a yes from an earlier game").
 */
export const nextGame = (): RecordState => newRecordState();

/** The game ended; the owner's download opens from now. Only the first end counts. */
export function endGame(state: RecordState, now: number): RecordState {
	return state.recording && state.endedAt === undefined ? { ...state, endedAt: now } : state;
}

/**
 * Whether `account` may download the whole recording: they own it and the game has ended, so
 * nobody can use it to learn what was said mid-game (Trevor, 2026-12-22: "access to all").
 */
export function mayDownloadAll(state: RecordState, account: string | undefined): boolean {
	return !!account && state.recording?.owner === account && state.endedAt !== undefined;
}

/** The people whose own device records their camera now: recording on, and they agreed. */
export function recordedCameras(state: RecordState | undefined): string[] {
	return state?.on ? [...state.cameras] : [];
}

/**
 * The Storyteller's switch. Turning it on starts a recording, or carries on the game's own one
 * if it was on before; `id` and `now` name a new one.
 */
export function switchRecording(
	state: RecordState,
	on: boolean,
	id: string,
	now: number,
	owner?: string
): RecordState {
	if (state.on === on) return state;
	if (!on) return { ...state, on: false };
	const recording = state.recording ?? { id, startedAt: now, ...(owner && { owner }) };
	return { ...state, on: true, recording };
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
