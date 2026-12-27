/**
 * Captions and recording in a room's call. Captions are written on the device of each person who
 * reads them (Trevor, 2026-12-23, picked "24 MB model, no server"), so the room only tells every
 * device who agreed to theirs being. For a recording it asks the Realtime SFU to
 * stream each opted-in speaker's microphone to the room's Transcriber
 * (transcribe/room-transcriber.ts), which cuts it into spoken lines and stores them.
 */
import {
	newTranscribeState,
	optIn,
	type TranscribeState
} from '../src/lib/core/transcribe/transcribe-rules.ts';
import type { VoiceMember, VoiceState } from '../src/lib/core/sync/room-voice.ts';
import type { Publication } from '../src/lib/core/sync/room-voice-pulls.ts';
import type {
	VoiceClientMessage,
	VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import type { RealtimeEnv, Sfu } from './realtime-sfu.ts';
import { avoids } from '../src/lib/core/sync/room-voice.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { sendText } from './room-sockets.ts';
import { namesOf, rosterOf } from './room-voice-roster.ts';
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

export interface TranscribeRoomEnv extends RealtimeEnv, RecordEnv {
	/** 'preview' on test builds, where kept transcripts are tried out. */
	ENVIRONMENT?: string;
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

/** One speaker's microphone, streaming to the Transcriber for the recording `record`. */
interface Stream {
	adapterId: string;
	key: string;
	sessionId: string;
	record: string;
}

type Sockets = { ws: WebSocket; speaker: string }[];

/** Someone's choice about what is written down or recorded of the call. */
export type ListenSwitch =
	| Extract<VoiceClientMessage, { type: 'voice-transcribe-keep' | 'voice-transcribe-me' }>
	| RecordMessage;

const LISTEN_SWITCHES: readonly string[] = [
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

async function loadTranscribe(ctx: DurableObjectState): Promise<TranscribeState> {
	return { ...newTranscribeState(), ...(await ctx.storage.get<TranscribeState>(STATE_KEY)) };
}

/**
 * Tells each voice socket whether it opted in to captions of its voice, and everyone who did;
 * and the same for recording (room-record.ts), with the `room` when its names may have changed.
 * Nobody is told of someone they are kept from (a voice channel's blocks).
 */
export async function tellTranscribing(
	ctx: DurableObjectState,
	env: TranscribeRoomEnv,
	sockets: Sockets,
	room?: RoomState
): Promise<void> {
	const roster = room ? rosterOf(room) : [];
	const state = await loadTranscribe(ctx);
	const streams = (await ctx.storage.get<Record<string, Stream>>(STREAMS_KEY)) ?? {};
	for (const { ws, speaker } of sockets) {
		send(ws, {
			type: 'voice-transcribing',
			kept: state.kept,
			me: state.optedIn.includes(speaker),
			// Their choice alone: whom each hears would tell everyone who the Storyteller talks to.
			speakers: state.optedIn.filter((id) => !avoids(roster, speaker, id))
		});
	}
	await tellRecording(ctx, env, sockets, Object.keys(streams), room && namesOf(room));
}

/** Someone's own choice; `true` when it changed. */
export async function transcribeMessage(
	ctx: DurableObjectState,
	env: TranscribeRoomEnv,
	speaker: string,
	message: ListenSwitch
): Promise<boolean> {
	if (message.type === 'voice-record' || message.type === 'voice-record-me')
		return recordMessage(ctx, env, speaker, message);
	const state = await loadTranscribe(ctx);
	if (message.type === 'voice-transcribe-keep') {
		// Test copies only, like the page its switch is on: in a game nothing says it came on after
		// someone let their voice be captioned.
		if (state.kept === message.on || (message.on && env.ENVIRONMENT !== 'preview')) return false;
		await ctx.storage.put(STATE_KEY, { ...state, kept: message.on });
		return true;
	}
	const next = optIn(state, speaker, message.on);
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
 * Starts and stops each speaker's stream to match who is recorded now. Called after every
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
	const record = await loadRecord(ctx);
	// One that has been off since joining isn't at the SFU yet: it streams once it is on.
	const mic = (pub: Publication) =>
		pub.tracks.find((track) => track.kind === 'audio' && !track.idle)?.name;
	const inCall = Object.entries(pubs).map(([speaker, pub]) => ({
		speaker,
		audio: Boolean(pub.connected && mic(pub))
	}));
	const recording = recordAvailable(env) ? record.recording?.id : undefined;
	const wanted = voice && recording ? recordedSpeakers(record, voice, roster, inCall) : [];
	const transcriber = env.ROOM_TRANSCRIBERS?.get(
		env.ROOM_TRANSCRIBERS.idFromName(ctx.id.toString())
	);
	let changed = false;
	// Stop streams nobody should be recorded on, and those from a session or a recording that's gone.
	const stop = Object.entries(streams).filter(
		([speaker, stream]) =>
			!wanted.includes(speaker) ||
			pubs[speaker]?.sessionId !== stream.sessionId ||
			stream.record !== recording
	);
	await closeStreams(
		ctx,
		sfu,
		stop.map(([, stream]) => stream.adapterId)
	);
	if (stop.length) {
		for (const [speaker, stream] of stop) {
			await transcriber?.forget(stream.key);
			delete streams[speaker];
		}
		changed = true;
	}
	const origin = await ctx.storage.get<string>(ORIGIN_KEY);
	if (transcriber && origin && recording) {
		for (const speaker of wanted) {
			const pub = pubs[speaker];
			const track = pub && mic(pub);
			if (streams[speaker] || !pub || !track) continue;
			const key = randomKey();
			await transcriber.expect(key, speaker, ctx.id.toString(), recording);
			const endpoint = `${origin.replace(/^http/, 'ws')}/api/transcribe/${ctx.id.toString()}/${key}`;
			try {
				const adapterId = await sfu.openAudioAdapter(pub.sessionId, track, endpoint);
				streams[speaker] = { adapterId, key, sessionId: pub.sessionId, record: recording };
				changed = true;
			} catch (error) {
				console.error('record open', speaker, String(error));
				await transcriber.forget(key);
			}
		}
	}
	if (changed) await ctx.storage.put(STREAMS_KEY, streams);
	return changed;
}

/** 32 random bytes, hex: the path secret the SFU streams to. */
function randomKey(): string {
	return [...crypto.getRandomValues(new Uint8Array(32))]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}
