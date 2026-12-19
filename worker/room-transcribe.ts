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

export interface TranscribeRoomEnv extends TranscribeEnv, RealtimeEnv {
	ROOM_TRANSCRIBERS?: DurableObjectNamespace<RoomTranscriber>;
}

const STATE_KEY = 'voice-transcribe';
const STREAMS_KEY = 'voice-transcribe-streams';
/** The room's public address, saved when a device connects: where the SFU streams to. */
const ORIGIN_KEY = 'origin';

export async function noteOrigin(ctx: DurableObjectState, url: string): Promise<void> {
	const origin = new URL(url).origin;
	if ((await ctx.storage.get<string>(ORIGIN_KEY)) !== origin)
		await ctx.storage.put(ORIGIN_KEY, origin);
}

/** One speaker's microphone, streaming to the Transcriber. */
interface Stream {
	adapterId: string;
	key: string;
	sessionId: string;
}

type Sockets = { ws: WebSocket; speaker: string }[];

function send(ws: WebSocket, message: VoiceServerMessage): void {
	sendText(ws, JSON.stringify(message));
}

export function transcribeAvailable(env: TranscribeRoomEnv): boolean {
	return Boolean(env.ROOM_TRANSCRIBERS) && transcribersOf(env).length > 0;
}

export async function loadTranscribe(ctx: DurableObjectState): Promise<TranscribeState> {
	return { ...newTranscribeState(), ...(await ctx.storage.get<TranscribeState>(STATE_KEY)) };
}

/** The transcription switches the room takes: the Storyteller's two, and each person's own. */
export type TranscribeSwitch = Extract<
	VoiceClientMessage,
	{ type: 'voice-transcribe' | 'voice-transcribe-keep' | 'voice-transcribe-me' }
>;

export const isTranscribeSwitch = (message: VoiceClientMessage): message is TranscribeSwitch =>
	message.type === 'voice-transcribe' ||
	message.type === 'voice-transcribe-keep' ||
	message.type === 'voice-transcribe-me';

/** Tells each voice socket whether transcription is on, whether it opted in, and who is heard. */
export async function tellTranscribing(
	ctx: DurableObjectState,
	env: TranscribeRoomEnv,
	sockets: Sockets
): Promise<void> {
	const state = await loadTranscribe(ctx);
	const streams = (await ctx.storage.get<Record<string, Stream>>(STREAMS_KEY)) ?? {};
	const available = transcribeAvailable(env);
	for (const { ws, speaker } of sockets) {
		send(ws, {
			type: 'voice-transcribing',
			available,
			on: available && state.on,
			kept: state.kept,
			me: state.optedIn.includes(speaker),
			speakers: Object.keys(streams)
		});
	}
}

/** The Storyteller's switch, or someone opting in or out; `true` when something changed. */
export async function transcribeMessage(
	ctx: DurableObjectState,
	env: TranscribeRoomEnv,
	speaker: string,
	message: TranscribeSwitch
): Promise<boolean> {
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
	const mic = (pub: Publication) => pub.tracks.find((track) => track.kind === 'audio')?.name;
	const wanted =
		voice && transcribeAvailable(env)
			? transcribedSpeakers(
					state,
					voice,
					roster,
					Object.entries(pubs).map(([speaker, pub]) => ({
						speaker,
						audio: Boolean(pub.connected && mic(pub))
					}))
				)
			: [];
	const transcriber = env.ROOM_TRANSCRIBERS?.get(
		env.ROOM_TRANSCRIBERS.idFromName(ctx.id.toString())
	);
	let changed = false;
	// Stop streams nobody should be transcribed on, and those from a session that's gone.
	const stop = Object.entries(streams).filter(
		([speaker, stream]) =>
			!wanted.includes(speaker) || pubs[speaker]?.sessionId !== stream.sessionId
	);
	if (stop.length) {
		await sfu.closeAdapters(stop.map(([, stream]) => stream.adapterId)).catch((error) => {
			console.error('transcribe close', String(error));
		});
		for (const [speaker, stream] of stop) {
			await transcriber?.forget(stream.key);
			delete streams[speaker];
		}
		changed = true;
	}
	const origin = await ctx.storage.get<string>(ORIGIN_KEY);
	if (transcriber && origin) {
		const hints: Hints = { language: 'en', vocabulary: state.vocabulary };
		for (const speaker of wanted) {
			const pub = pubs[speaker];
			const track = pub && mic(pub);
			if (streams[speaker] || !pub || !track) continue;
			const key = randomKey();
			await transcriber.expect(key, speaker, ctx.id.toString(), hints);
			const endpoint = `${origin.replace(/^http/, 'ws')}/api/transcribe/${ctx.id.toString()}/${key}`;
			try {
				const adapterId = await sfu.openAudioAdapter(pub.sessionId, track, endpoint);
				streams[speaker] = { adapterId, key, sessionId: pub.sessionId };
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
