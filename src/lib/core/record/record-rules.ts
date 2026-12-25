/**
 * Who is recorded in a room's call (recording, hidden on test builds; design:
 * https://claude.ai/artifact/25n6EwDJzSQS6aK4qLBRkM, Trevor picked A on 2026-12-18: the server
 * records voices from the call). The Storyteller turns recording on for the game; each person
 * opts in for their own voice. Like transcription, a stretch of speech is only ever played to
 * the people who heard it live (transcribe-rules.ts `lineReaders`, `readersOfLine`).
 */
import { STORYTELLER, type VoiceMember, type VoiceState } from '../sync/room-voice.ts';
import { heardSpeakers, type InCall } from '../transcribe/transcribe-rules.ts';
import { spaceFull } from './playback.ts';

/**
 * The consent wording a yes was given to (GDPR thread, /mnt/project-files/online-play/
 * recording/consent-wording.md): kept with each yes, so we can show what was agreed to.
 */
export const CONSENT_WORDING = '2026-12-23';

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

/** Who said yes to their own voice and camera, for a recording or a live stream (core/stream). */
export interface OwnChoices {
	/** People who agreed to their own voice. */
	optedIn: string[];
	/** People who agreed to their own camera (recorded on their own device). */
	cameras: string[];
	/** Every choice made this game, oldest first. */
	consents: Consent[];
	/**
	 * The Storyteller's device as the room knows it (room.ts `hostKeyHash`). When another takes
	 * over, the Storyteller's yes doesn't pass to them (`handOver`).
	 */
	host?: string;
}

export interface RecordState extends OwnChoices {
	/** The Storyteller turned recording on. */
	on: boolean;
	/**
	 * The recording this game writes to, made the first time recording is turned on; `owner` is
	 * the paying member's account id at that moment (room-pro.ts proPayer), kept on the server.
	 */
	recording?: { id: string; startedAt: number; owner?: string };
	/** The room's game these choices are for (room.ts `gameId`); a new one clears them. */
	game?: string;
	/** When the game ended (Game over or the room closing): the owner's download opens then. */
	endedAt?: number;
	/**
	 * When the Storyteller last tried to start a recording while its owner's recordings already
	 * filled their space (playback.ts `spaceFull`). Nothing starts until the owner deletes one;
	 * an old recording is never removed to make room.
	 */
	full?: number;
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
 * One person's own switches. Nothing of them is recorded or streamed without a yes that says they are 18 or
 * over; a no always lands. Every choice is kept as given (`consents`).
 */
export function chooseOwn<State extends OwnChoices>(
	state: State,
	speaker: string,
	choice: OwnChoice,
	now: number,
	wording = CONSENT_WORDING
): State {
	const yes = choice.adult;
	const voice = yes && choice.voice;
	const camera = yes && choice.camera;
	const without = (list: string[]) => list.filter((s) => s !== speaker);
	const theirs = state.consents.filter((c) => c.speaker === speaker);
	// Their first answer stays, so what they first agreed to can always be shown.
	const dropped = theirs.length >= CONSENTS_KEPT ? theirs[1] : undefined;
	return {
		...state,
		optedIn: voice ? [...without(state.optedIn), speaker] : without(state.optedIn),
		cameras: camera ? [...without(state.cameras), speaker] : without(state.cameras),
		consents: [
			...state.consents.filter((c) => c !== dropped),
			{ speaker, voice, camera, adult: choice.adult, at: now, wording }
		]
	};
}

/**
 * How many of one person's choices a game keeps: their first and the newest, enough to show
 * what they agreed to and when, while someone flicking a switch can't fill the room's storage.
 */
export const CONSENTS_KEPT = 20;

/**
 * A new game in the room: recording is off and nobody's yes carries over (consent wording,
 * section 4.1: "Never remember a yes from an earlier game").
 */
export const nextGame = (): RecordState => newRecordState();

/**
 * The game ended: recording stops, so nothing said after it lands in a file people think is
 * finished, and the owner's download opens from now. Only the first end counts.
 */
export function endGame(state: RecordState, now: number): RecordState {
	if (!state.recording || state.endedAt !== undefined)
		return state.on ? { ...state, on: false } : state;
	return { ...state, on: false, endedAt: now };
}

/**
 * Follows the room's game: the first one it sees is noted, a different one starts afresh
 * (`nextGame`), and Game over or going back to no game ends the recording (`endGame`). The
 * same state when nothing changed.
 */
export function forGame(
	state: RecordState,
	game: string | undefined,
	over: boolean,
	now: number
): RecordState {
	// Back to the lobby with no game: a recording of the last one ends there.
	if (!game) return state.game === undefined ? state : endGame(state, now);
	if (state.game === undefined) return forGame({ ...state, game }, game, over, now);
	if (state.game !== game) return { ...nextGame(), game };
	if (over) return endGame(state, now);
	// Game over taken back: the game goes on, so the owner's download closes again.
	if (state.endedAt === undefined) return state;
	const going = { ...state };
	delete going.endedAt;
	return going;
}

/**
 * The room's Storyteller device is `host`. The first one is noted; when another takes over (a
 * transfer), whoever is Storyteller now hasn't agreed to anything, so the Storyteller's voice
 * and camera are no longer recorded or streamed until they say yes themselves (consent wording 4.12).
 */
export function handOver<State extends OwnChoices>(state: State, host: string): State {
	if (state.host === host) return state;
	if (state.host === undefined) return { ...state, host };
	const others = (list: string[]) => list.filter((speaker) => speaker !== STORYTELLER);
	return { ...state, host, optedIn: others(state.optedIn), cameras: others(state.cameras) };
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
	owner?: string,
	ownerUsed?: number
): RecordState {
	if (state.on === on) return state;
	if (!on) return { ...state, on: false };
	// An ended recording isn't carried on: the next game makes a new one.
	if (state.endedAt !== undefined) return state;
	// A new recording needs room in its owner's space; the same game's goes on regardless.
	if (!state.recording && owner && ownerUsed !== undefined && spaceFull(ownerUsed))
		return { ...state, full: now };
	const recording = state.recording ?? { id, startedAt: now, ...(owner && { owner }) };
	const next: RecordState = { ...state, on: true, recording };
	delete next.full;
	return next;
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
