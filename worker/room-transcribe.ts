/**
 * Captions in a room's call (design: https://claude.ai/artifact/KeqpeeMEXyex3uJ39H2LgW).
 * The room asks the Realtime SFU to stream each opted-in speaker's microphone to the room's
 * Transcriber (transcribe/room-transcriber.ts), which cuts it into spoken lines and asks the
 * models. A device that can (features/voice/own-captions.ts) sends its own lines there instead,
 * already cut and compressed, for about half the cost and sooner (measured 2026-12-23). Each line comes back here and goes only to the people who heard it live, by the
 * call's own rule (core/transcribe/transcribe-rules.ts). Nothing is stored: lines go out once.
 */
import {
	lineReaders,
	newTranscribeState,
	optIn,
	ownSpeakers,
	readCaptions,
	readersOfLine,
	transcribedSpeakers,
	type TranscribeState
} from '../src/lib/core/transcribe/transcribe-rules.ts';
import {
	cleanVocabulary,
	type Hints,
	type TranscriptLine
} from '../src/lib/core/transcribe/transcriber.ts';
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
/** Adapters the SFU was asked to close and didn't, by id: how often it was asked. */
const CLOSING_KEY = 'voice-transcribe-closing';
/** Asks before an adapter is given up on; one whose speaker left the call ends by itself. */
const CLOSE_TRIES = 5;
/** The room's public address, saved when a device connects: where the SFU streams to. */
const ORIGIN_KEY = 'origin';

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
	/** The SFU's adapter for it; none when the speaker's own device sends the lines. */
	adapterId?: string;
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
			{
				type:
					| 'voice-captions'
					| 'voice-caption-words'
					| 'voice-transcribe-keep'
					| 'voice-transcribe-me';
			}
	  >
	| RecordMessage;

const LISTEN_SWITCHES: readonly string[] = [
	'voice-captions',
	'voice-caption-words',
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
 * Tells each voice socket whether it reads captions, whether it opted in, and everyone who did;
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
		const own = streams[speaker];
		send(ws, {
			type: 'voice-transcribing',
			available,
			reading: state.reading.includes(speaker),
			kept: state.kept,
			me: state.optedIn.includes(speaker),
			// Not whose streams run: at night that would tell everyone who the Storyteller talks to.
			speakers: state.optedIn,
			...(own && !own.adapterId && { send: streamPath(ctx, own.key) })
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

/** Someone's own choice, or the game's names; `true` when the call's streams may change. */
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
		// Test copies only, like the page its switch is on: in a game nothing says it came on after
		// someone let their voice be captioned.
		if (state.kept === message.on || (message.on && env.ENVIRONMENT !== 'preview')) return false;
		await ctx.storage.put(STATE_KEY, { ...state, kept: message.on });
		return true;
	}
	if (message.type === 'voice-caption-words') {
		// For the lines from the next stream on; nobody is told, as nothing else changes.
		await ctx.storage.put(STATE_KEY, { ...state, vocabulary: message.words });
		return false;
	}
	const choose = message.type === 'voice-captions' ? readCaptions : optIn<TranscribeState>;
	const next = choose(state, speaker, message.on);
	if (next === state) return false;
	await ctx.storage.put(STATE_KEY, next);
	return true;
}

/**
 * Closes adapters, and asks again for those that didn't close before. Their streams are already
 * forgotten, so the Transcriber takes nothing more from them and a new one can start.
 */
async function closeStreams(
	ctx: DurableObjectState,
	sfu: Sfu,
	adapterIds: string[]
): Promise<void> {
	const before = (await ctx.storage.get<Record<string, number>>(CLOSING_KEY)) ?? {};
	const asked = [...new Set([...Object.keys(before), ...adapterIds])];
	if (!asked.length) return;
	const { failed } = await sfu.closeAdapters(asked);
	const still = Object.fromEntries(
		failed
			.map((id) => [id, (before[id] ?? 0) + 1])
			.filter(([, tries]) => Number(tries) < CLOSE_TRIES)
	);
	if (Object.keys(still).length) await ctx.storage.put(CLOSING_KEY, still);
	else if (Object.keys(before).length) await ctx.storage.delete(CLOSING_KEY);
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
	pubs: Record<string, Publication>,
	names: Record<string, string> = {}
): Promise<boolean> {
	const streams = (await ctx.storage.get<Record<string, Stream>>(STREAMS_KEY)) ?? {};
	const state = await loadTranscribe(ctx);
	const record = await loadRecord(ctx);
	// One that has been off since joining isn't at the SFU yet: it streams once it is on.
	const mic = (pub: Publication) =>
		pub.tracks.find((track) => track.kind === 'audio' && !track.idle)?.name;
	const inCall = Object.entries(pubs).map(([speaker, pub]) => ({
		speaker,
		audio: Boolean(pub.connected && mic(pub))
	}));
	const captioning = voice && transcribeAvailable(env);
	const recording = recordAvailable(env) ? record.recording?.id : undefined;
	// A recording is made from the SFU's stream, so whoever agreed to theirs keeps to that.
	const own = captioning
		? ownSpeakers(state, inCall).filter(
				(speaker) =>
					pubs[speaker].ownCaptions && !(recording && record.on && record.optedIn.includes(speaker))
			)
		: [];
	const transcribed = captioning
		? [...new Set([...own, ...transcribedSpeakers(state, voice, roster, inCall)])]
		: [];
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
			!wanted.includes(speaker) ||
			pubs[speaker]?.sessionId !== stream.sessionId ||
			own.includes(speaker) === Boolean(stream.adapterId)
	);
	await closeStreams(
		ctx,
		sfu,
		stop.flatMap(([, stream]) => stream.adapterId ?? [])
	);
	if (stop.length) {
		for (const [speaker, stream] of stop) {
			await transcriber?.forget(stream.key);
			delete streams[speaker];
		}
		changed = true;
	}
	const origin = await ctx.storage.get<string>(ORIGIN_KEY);
	if (transcriber && origin) {
		// The players' names first, so a long script never crowds them out.
		const vocabulary = cleanVocabulary([...Object.values(names), ...state.vocabulary]);
		const hints: Hints = { language: 'en', vocabulary };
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
			if (own.includes(speaker)) {
				// Its own device is told where to send its lines (tellTranscribing).
				streams[speaker] = { key, sessionId: pub.sessionId, ...now };
				changed = true;
				continue;
			}
			const endpoint = `${origin.replace(/^http/, 'ws')}${streamPath(ctx, key)}`;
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
 * Who reads what `speaker` says now: everyone in the call who hears them and reads captions,
 * and themselves if they do. None when they opted out since.
 */
export async function transcriptReaders(
	ctx: DurableObjectState,
	voice: VoiceState | undefined,
	roster: VoiceMember[],
	inCall: string[],
	speaker: string
): Promise<string[]> {
	const state = await loadTranscribe(ctx);
	if (!voice || !state.optedIn.includes(speaker)) return [];
	const reading = inCall.filter((who) => state.reading.includes(who));
	return lineReaders(voice, roster, speaker, reading);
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

/** Where a stream's sound goes: from the SFU, or line by line from the speaker's own device. */
function streamPath(ctx: DurableObjectState, key: string): string {
	return `/api/transcribe/${ctx.id.toString()}/${key}`;
}

/** 32 random bytes, hex: the path secret a stream goes to. */
function randomKey(): string {
	return [...crypto.getRandomValues(new Uint8Array(32))]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}
