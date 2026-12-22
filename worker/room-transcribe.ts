/**
 * Transcription in a room's call (spike, design: https://claude.ai/artifact/KeqpeeMEXyex3uJ39H2LgW).
 * The room asks the Realtime SFU to stream each opted-in speaker's microphone to the room's
 * Transcriber (transcribe/room-transcriber.ts), which cuts it into spoken lines and asks the
 * models. Each line comes back here and goes only to the people who heard it live, by the
 * call's own rule (core/transcribe/transcribe-rules.ts). Nothing is stored: lines go out once.
 */
import {
	lineReaders,
	newTranscribeState,
	optIn,
	readersOfLine,
	transcribedSpeakers,
	type TranscribeState
} from '../src/lib/core/transcribe/transcribe-rules.ts';
import type { Hints, TranscriptLine } from '../src/lib/core/transcribe/transcriber.ts';
import type { VoiceMember, VoiceState } from '../src/lib/core/sync/room-voice.ts';
import type { Publication } from '../src/lib/core/sync/room-voice-pulls.ts';
import type {
	VoiceClientMessage,
	VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import type { RealtimeEnv, Sfu } from './realtime-sfu.ts';
import { sendText } from './room-sockets.ts';
import { transcribersOf, type TranscribeEnv } from './transcribe/adapters/index.ts';
import type { RoomTranscriber } from './transcribe/room-transcriber.ts';
import { recordedSpeakers } from '../src/lib/core/record/record-rules.ts';
import {
	loadRecord,
	recordAvailable,
	recordMessage,
	tellRecording,
	type RecordEnv,
	type RecordMessage
} from './room-record.ts';

export interface TranscribeRoomEnv extends TranscribeEnv, RealtimeEnv, RecordEnv {
	ROOM_TRANSCRIBERS?: DurableObjectNamespace<RoomTranscriber>;
}

const STATE_KEY = 'voice-transcribe';
const STREAMS_KEY = 'voice-transcribe-streams';
/** The room's public address, saved when a device connects: where the SFU streams to. */
const ORIGIN_KEY = 'origin';
const ROOM_IDLE_KEY = 'room-idle-at';
const CLEANUP_RETRY_KEY = 'voice-transcribe-retry-at';
const CLEANUP_ATTEMPTS_KEY = 'voice-transcribe-retry-attempts';
const PULL_CLEANUP_RETRY_KEY = 'voice-pull-retry-at';
const PULL_CLEANUP_ATTEMPTS_KEY = 'voice-pull-retry-attempts';

/** Keeps the room-expiry alarm and SFU cleanup retry on one Durable Object alarm. */
export async function scheduleRoomAlarm(
	ctx: DurableObjectState,
	retryAt?: number | null
): Promise<void> {
	if (retryAt === null) await ctx.storage.delete(CLEANUP_RETRY_KEY);
	else if (retryAt !== undefined) await ctx.storage.put(CLEANUP_RETRY_KEY, retryAt);
	let idleAt = await ctx.storage.get<number>(ROOM_IDLE_KEY);
	// Migrate a pre-existing room-idle alarm before replacing it with the earlier retry.
	if (idleAt === undefined) {
		const legacyAlarm = await ctx.storage.getAlarm();
		if (legacyAlarm !== null) {
			idleAt = legacyAlarm;
			await ctx.storage.put(ROOM_IDLE_KEY, idleAt);
		}
	}
	const retry = await ctx.storage.get<number>(CLEANUP_RETRY_KEY);
	const pullRetry = await ctx.storage.get<number>(PULL_CLEANUP_RETRY_KEY);
	const deadlines = [idleAt, retry, pullRetry].filter((at): at is number => typeof at === 'number');
	if (deadlines.length) await ctx.storage.setAlarm(Math.min(...deadlines));
	else await ctx.storage.deleteAlarm();
}

/** Retries failed adapter closes with bounded exponential backoff, surviving room hibernation. */
export async function noteCleanupRetry(ctx: DurableObjectState, failed: boolean): Promise<void> {
	if (!failed) {
		await ctx.storage.delete(CLEANUP_ATTEMPTS_KEY);
		await scheduleRoomAlarm(ctx, null);
		return;
	}
	const scheduled = await ctx.storage.get<number>(CLEANUP_RETRY_KEY);
	if (scheduled !== undefined && scheduled > Date.now()) return;
	const attempts = ((await ctx.storage.get<number>(CLEANUP_ATTEMPTS_KEY)) ?? 0) + 1;
	await ctx.storage.put(CLEANUP_ATTEMPTS_KEY, attempts);
	const delay = Math.min(30_000 * 2 ** Math.min(attempts - 1, 5), 15 * 60_000);
	await scheduleRoomAlarm(ctx, Date.now() + delay);
}

/** Retries failed SFU subscription closes independently of transcription adapter cleanup. */
export async function notePullCleanupRetry(ctx: DurableObjectState, failed: boolean): Promise<void> {
	if (!failed) {
		await ctx.storage.delete(PULL_CLEANUP_ATTEMPTS_KEY);
		await ctx.storage.delete(PULL_CLEANUP_RETRY_KEY);
		await scheduleRoomAlarm(ctx);
		return;
	}
	const scheduled = await ctx.storage.get<number>(PULL_CLEANUP_RETRY_KEY);
	if (scheduled !== undefined && scheduled > Date.now()) return;
	const attempts = ((await ctx.storage.get<number>(PULL_CLEANUP_ATTEMPTS_KEY)) ?? 0) + 1;
	await ctx.storage.put(PULL_CLEANUP_ATTEMPTS_KEY, attempts);
	const delay = Math.min(30_000 * 2 ** Math.min(attempts - 1, 5), 15 * 60_000);
	await ctx.storage.put(PULL_CLEANUP_RETRY_KEY, Date.now() + delay);
	await scheduleRoomAlarm(ctx);
}

export async function noteOrigin(ctx: DurableObjectState, url: string): Promise<void> {
	const origin = new URL(url).origin;
	if ((await ctx.storage.get<string>(ORIGIN_KEY)) !== origin)
		await ctx.storage.put(ORIGIN_KEY, origin);
}

/**
 * One speaker's microphone, streaming to the Transcriber: to transcribe, to record to the
 * recording `record`, or both (room-record.ts).
 */
interface Stream {
	adapterId: string;
	key: string;
	sessionId: string;
	transcribe?: boolean;
	record?: string;
}

type Sockets = { ws: WebSocket; speaker: string }[];

/** A switch for what the room's Transcriber listens for: transcription or recording. */
export type ListenSwitch =
	| Extract<
			VoiceClientMessage,
			{ type: 'voice-transcribe' | 'voice-transcribe-keep' | 'voice-transcribe-me' }
	  >
	| RecordMessage;

const LISTEN_SWITCHES: readonly string[] = [
	'voice-transcribe',
	'voice-transcribe-keep',
	'voice-transcribe-me',
	'voice-record',
	'voice-record-me'
];

export function isListenSwitch(message: VoiceClientMessage): message is ListenSwitch {
	return LISTEN_SWITCHES.includes(message.type);
}

function send(ws: WebSocket, message: VoiceServerMessage): void {
	sendText(ws, JSON.stringify(message));
}

export function transcribeAvailable(env: TranscribeRoomEnv): boolean {
	return Boolean(env.ROOM_TRANSCRIBERS) && transcribersOf(env).length > 0;
}

export async function loadTranscribe(ctx: DurableObjectState): Promise<TranscribeState> {
	return { ...newTranscribeState(), ...(await ctx.storage.get<TranscribeState>(STATE_KEY)) };
}

/**
 * Tells each voice socket whether transcription is on, whether it opted in, and who is heard;
 * and the same for recording (room-record.ts), with the room's `names` when they may have changed.
 */
export async function tellTranscribing(
	ctx: DurableObjectState,
	env: TranscribeRoomEnv,
	sockets: Sockets,
	names?: Record<string, string>
): Promise<void> {
	const state = await loadTranscribe(ctx);
	const streams = (await ctx.storage.get<Record<string, Stream>>(STREAMS_KEY)) ?? {};
	const available = transcribeAvailable(env);
	const speakers = (want: (stream: Stream) => boolean) =>
		Object.entries(streams)
			.filter(([, stream]) => want(stream))
			.map(([speaker]) => speaker);
	for (const { ws, speaker } of sockets) {
		send(ws, {
			type: 'voice-transcribing',
			available,
			on: available && state.on,
			kept: state.kept,
			me: state.optedIn.includes(speaker),
			speakers: speakers((stream) => stream.transcribe !== false)
		});
	}
	await tellRecording(
		ctx,
		env,
		sockets,
		speakers((stream) => !!stream.record),
		names
	);
}

/** The Storyteller's switch, or someone opting in or out; `true` when something changed. */
export async function transcribeMessage(
	ctx: DurableObjectState,
	env: TranscribeRoomEnv,
	speaker: string,
	message: ListenSwitch
): Promise<boolean> {
	if (message.type === 'voice-record' || message.type === 'voice-record-me')
		return recordMessage(ctx, env, speaker, message);
	if (!transcribeAvailable(env)) return false;
	const state = await loadTranscribe(ctx);
	if (message.type === 'voice-transcribe-keep') {
		if (state.kept === message.on) return false;
		await ctx.storage.put(STATE_KEY, { ...state, kept: message.on });
		return true;
	}
	const next: TranscribeState =
		message.type === 'voice-transcribe-me'
			? optIn(state, speaker, message.on)
			: {
					...state,
					on: message.on,
					...(message.words && { vocabulary: message.words })
				};
	if (next === state) return false;
	await ctx.storage.put(STATE_KEY, next);
	return true;
}

/**
 * Starts and stops each speaker's stream to match who is transcribed now. Called after every
 * change to the call, one step at a time (room-voice.ts `serial`).
 */
export async function reconcileStreams(
	ctx: DurableObjectState,
	env: TranscribeRoomEnv,
	sfu: Sfu,
	voice: VoiceState | undefined,
	roster: VoiceMember[],
	pubs: Record<string, Publication>
): Promise<boolean> {
	const streams = (await ctx.storage.get<Record<string, Stream>>(STREAMS_KEY)) ?? {};
	const state = await loadTranscribe(ctx);
	const record = await loadRecord(ctx);
	const mic = (pub: Publication) => pub.tracks.find((track) => track.kind === 'audio')?.name;
	const inCall = Object.entries(pubs).map(([speaker, pub]) => ({
		speaker,
		audio: Boolean(pub.connected && mic(pub))
	}));
	const transcribed =
		voice && transcribeAvailable(env) ? transcribedSpeakers(state, voice, roster, inCall) : [];
	const recording = recordAvailable(env) ? record.recording?.id : undefined;
	const recorded = voice && recording ? recordedSpeakers(record, voice, roster, inCall) : [];
	/** What each wanted stream is for. */
	const purpose = (speaker: string) => ({
		transcribe: transcribed.includes(speaker),
		...(recorded.includes(speaker) && { record: recording })
	});
	const wanted = [...new Set([...transcribed, ...recorded])];
	const transcriber = env.ROOM_TRANSCRIBERS?.get(
		env.ROOM_TRANSCRIBERS.idFromName(ctx.id.toString())
	);
	let changed = false;
	// Stop streams nobody should be transcribed or recorded on, and those from a session that's gone.
	const stop = Object.entries(streams).filter(
		([speaker, stream]) =>
			!wanted.includes(speaker) || pubs[speaker]?.sessionId !== stream.sessionId
	);
	if (stop.length) {
		const { closed, failed } = await sfu.closeAdapters(stop.map(([, stream]) => stream.adapterId));
		await noteCleanupRetry(ctx, failed.length > 0);
		const stopped = new Set(closed);
		for (const [speaker, stream] of stop) {
			if (!stopped.has(stream.adapterId)) continue;
			await transcriber?.forget(stream.key);
			delete streams[speaker];
			changed = true;
		}
		// Failed closes remain in durable state. The next room sync retries them; forgetting
		// their keys here would leave an untracked PCM stream running and billing egress.
	}
	const origin = await ctx.storage.get<string>(ORIGIN_KEY);
	if (transcriber && origin) {
		const hints: Hints = { language: 'en', vocabulary: state.vocabulary };
		for (const speaker of wanted) {
			const pub = pubs[speaker];
			const track = pub && mic(pub);
			const now = purpose(speaker);
			const running = streams[speaker];
			// Still streaming, but now for something else: the Transcriber is told what for.
			if (running && (running.transcribe !== now.transcribe || running.record !== now.record)) {
				await transcriber.expect(running.key, speaker, ctx.id.toString(), hints, now);
				streams[speaker] = { ...running, transcribe: now.transcribe, record: now.record };
				changed = true;
			}
			if (running || !pub || !track) continue;
			const key = randomKey();
			await transcriber.expect(key, speaker, ctx.id.toString(), hints, now);
			const endpoint = `${origin.replace(/^http/, 'ws')}/api/transcribe/${ctx.id.toString()}/${key}`;
			try {
				const adapterId = await sfu.openAudioAdapter(pub.sessionId, track, endpoint);
				streams[speaker] = { adapterId, key, sessionId: pub.sessionId, ...now };
				changed = true;
			} catch (error) {
				console.error('transcribe open', speaker, String(error));
				await transcriber.forget(key);
			}
		}
	}
	if (changed) await ctx.storage.put(STREAMS_KEY, streams);
	return changed;
}

/**
 * Who reads what `speaker` says now: everyone in the call who hears them, and themselves.
 * None when transcription is off or they opted out since.
 */
export async function transcriptReaders(
	ctx: DurableObjectState,
	voice: VoiceState | undefined,
	roster: VoiceMember[],
	inCall: string[],
	speaker: string
): Promise<string[]> {
	const state = await loadTranscribe(ctx);
	if (!voice || !state.on || !state.optedIn.includes(speaker)) return [];
	return lineReaders(voice, roster, speaker, inCall);
}

/** Sends a finished line to those who heard all of it. */
export async function deliverLine(
	sockets: Sockets,
	line: TranscriptLine,
	atStart: string[],
	atEnd: string[]
): Promise<void> {
	const readers = readersOfLine(atStart, atEnd);
	for (const { ws, speaker } of sockets) {
		if (readers.includes(speaker)) send(ws, { type: 'voice-transcript', line });
	}
}

/** 32 random bytes, hex: the path secret the SFU streams to. */
function randomKey(): string {
	return [...crypto.getRandomValues(new Uint8Array(32))]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}
