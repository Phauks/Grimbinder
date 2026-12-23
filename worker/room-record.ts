/**
 * Recording in a room's call (hidden: test builds only; design:
 * https://claude.ai/artifact/25n6EwDJzSQS6aK4qLBRkM, Trevor picked A on 2026-12-18). It rides
 * transcription's path: the SFU streams each opted-in microphone to the room's Transcriber
 * (transcribe/room-transcriber.ts), which writes each spoken line to the RECORDINGS bucket with
 * the people who heard it live. Each person gets a listen key for the lines they heard; the
 * bucket keeps only a hash of it (people.json).
 */
import { lineReaders } from '../src/lib/core/transcribe/transcribe-rules.ts';
import { isAdult, type AccountEnv } from './account/objects.ts';
import { socketAccount } from './room-accounts.ts';
import { proPayer } from './room-pro.ts';
import {
	chooseOwn,
	forGame,
	newRecordState,
	recordedCameras,
	switchRecording,
	type RecordState
} from '../src/lib/core/record/record-rules.ts';
import {
	keyHash,
	consentsKey,
	endedKey,
	peopleKey,
	randomHex,
	type RecordingPeople
} from '../src/lib/core/record/recording.ts';
import { camerasKey } from '../src/lib/core/record/camera-clips.ts';
import type { VoiceMember, VoiceState } from '../src/lib/core/sync/room-voice.ts';
import type { VoiceClientMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import { sendText } from './room-sockets.ts';

export interface RecordEnv {
	ENVIRONMENT?: string;
	/** Bound on Previews only (wrangler.jsonc `previews`): production can't record. */
	RECORDINGS?: R2Bucket;
}

const STATE_KEY = 'voice-record';
/** Each person's listen key for this game's recording, by speaker. */
const KEYS_KEY = 'voice-record-keys';

type Sockets = { ws: WebSocket; speaker: string }[];
export type RecordMessage = Extract<
	VoiceClientMessage,
	{ type: 'voice-record' | 'voice-record-me' }
>;

export function recordAvailable(env: RecordEnv & { ROOM_TRANSCRIBERS?: unknown }): boolean {
	return env.ENVIRONMENT === 'preview' && Boolean(env.RECORDINGS && env.ROOM_TRANSCRIBERS);
}

export async function loadRecord(ctx: DurableObjectState): Promise<RecordState> {
	return { ...newRecordState(), ...(await ctx.storage.get<RecordState>(STATE_KEY)) };
}

/**
 * Someone's own choice as the room takes it: a signed-in person's yes to 18 or over must be the
 * account's own answer too (consent wording; the device keeps it for someone with no account).
 * When the account can't be asked, the yes doesn't count, so nothing of them is recorded.
 */
export async function checkedChoice<M extends { adult: boolean }>(
	ctx: DurableObjectState,
	env: AccountEnv,
	ws: WebSocket,
	message: M
): Promise<M> {
	const account = socketAccount(ctx, ws);
	if (!message.adult || !account) return message;
	const adult = await isAdult(env, account).catch(() => false);
	return adult ? message : { ...message, adult: false };
}

/** The Storyteller's switch, or someone agreeing or taking it back; `true` when it changed. */
export async function recordMessage(
	ctx: DurableObjectState,
	env: RecordEnv & { ROOM_TRANSCRIBERS?: unknown },
	speaker: string,
	message: RecordMessage
): Promise<boolean> {
	if (!recordAvailable(env)) return false;
	return oneAtATime(ctx, () => applyMessage(ctx, env, speaker, message));
}

async function applyMessage(
	ctx: DurableObjectState,
	env: RecordEnv,
	speaker: string,
	message: RecordMessage
): Promise<boolean> {
	const state = await loadRecord(ctx);
	const next =
		message.type === 'voice-record-me'
			? chooseOwn(state, speaker, message, Date.now())
			: switchRecording(state, message.on, randomHex(), Date.now(), await proPayer(ctx));
	if (next === state) return false;
	await saveRecord(ctx, env, state, next);
	return true;
}

const JSON_FILE = { httpMetadata: { contentType: 'application/json' } };

const queues = new WeakMap<DurableObjectState, Promise<unknown>>();

/**
 * Runs each change to the recording state after the last has finished. A change waits on the
 * bucket, which lets the room take other messages meanwhile; without this, two changes could
 * both read the same state and the bucket's files end up written in the wrong order.
 */
function oneAtATime<T>(ctx: DurableObjectState, change: () => Promise<T>): Promise<T> {
	const run = (queues.get(ctx) ?? Promise.resolve()).then(change, change);
	queues.set(
		ctx,
		run.catch(() => undefined)
	);
	return run;
}

/**
 * Stores the room's recording state, and what the bucket keeps beside the recording: each yes
 * for its 30 days, as the room forgets them at the next game, and whose camera is filmed now,
 * which the clip upload route checks (camera-clips.ts).
 */
async function saveRecord(
	ctx: DurableObjectState,
	env: RecordEnv,
	state: RecordState,
	next: RecordState
): Promise<void> {
	await ctx.storage.put(STATE_KEY, next);
	const bucket = env.RECORDINGS;
	if (!bucket) return;
	const same = next.recording?.id === state.recording?.id;
	if (next.recording && (!same || next.consents !== state.consents))
		await bucket.put(consentsKey(next.recording.id), JSON.stringify(next.consents), JSON_FILE);
	const filmed = (s: RecordState) => JSON.stringify(recordedCameras(s));
	// The last game's recording films nobody once the room has moved on.
	if (state.recording && !same) await bucket.put(camerasKey(state.recording.id), '[]', JSON_FILE);
	if (next.recording && (!same || filmed(next) !== filmed(state)))
		await bucket.put(camerasKey(next.recording.id), filmed(next), JSON_FILE);
	// The owner's whole download opens at Game over (routes.ts opensAll).
	if (next.recording && next.endedAt !== undefined && (!same || state.endedAt === undefined))
		await bucket.put(
			endedKey(next.recording.id),
			JSON.stringify({ endedAt: next.endedAt }),
			JSON_FILE
		);
}

/**
 * The room's game changed or ended (record-rules.ts forGame): a new game forgets every yes and
 * starts no recording; Game over ends this one. A recording made on someone's Pro stops when
 * the game no longer has Pro (room-pro-changed.ts runs this then). `true` when the call's
 * streams may change.
 */
export async function followRecordGame(
	ctx: DurableObjectState,
	env: RecordEnv & { ROOM_TRANSCRIBERS?: unknown },
	room: { gameId?: string; ended?: { gameId: string } }
): Promise<boolean> {
	if (!recordAvailable(env)) return false;
	return oneAtATime(ctx, () => applyGame(ctx, env, room));
}

async function applyGame(
	ctx: DurableObjectState,
	env: RecordEnv,
	room: { gameId?: string; ended?: { gameId: string } }
): Promise<boolean> {
	const state = await loadRecord(ctx);
	const over = !!room.gameId && room.ended?.gameId === room.gameId;
	const game = forGame(state, room.gameId, over, Date.now());
	const proGone = game.on && !!game.recording?.owner && !(await proPayer(ctx));
	const next = proGone ? switchRecording(game, false, '', Date.now()) : game;
	if (next === state) return false;
	await saveRecord(ctx, env, state, next);
	return next.optedIn !== state.optedIn || next.cameras !== state.cameras || next.on !== state.on;
}

/**
 * Tells each voice socket whether recording is on, whether its own voice is, whose voices are
 * recorded now, and its own listen key for the game's recording. Keys are made here the first
 * time someone is told, and the bucket's people file is rewritten with their hashes and names.
 */
export async function tellRecording(
	ctx: DurableObjectState,
	env: RecordEnv & { ROOM_TRANSCRIBERS?: unknown },
	sockets: Sockets,
	recorded: string[],
	names: Record<string, string> | undefined
): Promise<void> {
	const available = recordAvailable(env);
	const state = await loadRecord(ctx);
	const recording = available ? state.recording : undefined;
	const owner = recording?.owner;
	const ownerSpeaker = owner
		? sockets.find(({ ws }) => socketAccount(ctx, ws) === owner)?.speaker
		: undefined;
	const keys = recording ? await keysFor(ctx, env, recording, sockets, names, ownerSpeaker) : {};
	for (const { ws, speaker } of sockets) {
		sendText(
			ws,
			JSON.stringify({
				type: 'voice-recording',
				available,
				on: available && state.on,
				me: state.optedIn.includes(speaker),
				camera: state.cameras.includes(speaker),
				speakers: recorded,
				cameras: available ? recordedCameras(state) : [],
				...(recording && keys[speaker] && { recording: { id: recording.id, key: keys[speaker] } })
			})
		);
	}
}

async function keysFor(
	ctx: DurableObjectState,
	env: RecordEnv,
	recording: { id: string; startedAt: number },
	sockets: Sockets,
	names: Record<string, string> | undefined,
	ownerNow: string | undefined
): Promise<Record<string, string>> {
	type Stored = {
		id: string;
		keys: Record<string, string>;
		names: Record<string, string>;
		owner?: string;
	};
	const stored = await ctx.storage.get<Stored>(KEYS_KEY);
	const same = stored?.id === recording.id;
	const keys = same ? { ...stored.keys } : {};
	const known = { ...(same ? stored.names : {}), ...names };
	// The owner's seat, found once they are in the call, stays theirs if they leave it.
	const owner = (same ? stored.owner : undefined) ?? ownerNow;
	const fresh = sockets.filter(({ speaker }) => !keys[speaker]);
	for (const { speaker } of fresh) keys[speaker] = randomHex();
	const unchanged =
		same &&
		!fresh.length &&
		owner === stored.owner &&
		JSON.stringify(known) === JSON.stringify(stored.names);
	if (unchanged) return keys;
	await ctx.storage.put(KEYS_KEY, {
		id: recording.id,
		keys,
		names: known,
		...(owner && { owner })
	} satisfies Stored);
	// The bucket holds only each key's hash, never the key.
	const people: RecordingPeople = {
		keys: {},
		names: known,
		startedAt: recording.startedAt,
		...(owner && { owner })
	};
	for (const [speaker, key] of Object.entries(keys)) people.keys[await keyHash(key)] = speaker;
	await env.RECORDINGS?.put(peopleKey(recording.id), JSON.stringify(people), {
		httpMetadata: { contentType: 'application/json' }
	});
	return keys;
}

/**
 * Who heard `speaker` now, for a recorded line: everyone in the call who hears them, and
 * themselves. None when recording is off or they took their agreement back.
 */
export async function recordReaders(
	ctx: DurableObjectState,
	voice: VoiceState | undefined,
	roster: VoiceMember[],
	inCall: string[],
	speaker: string
): Promise<string[]> {
	const state = await loadRecord(ctx);
	if (!voice || !state.on || !state.recording || !state.optedIn.includes(speaker)) return [];
	return lineReaders(voice, roster, speaker, inCall);
}
