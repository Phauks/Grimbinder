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
	handOver,
	newRecordState,
	recordedCameras,
	switchRecording,
	type RecordState
} from '../src/lib/core/record/record-rules.ts';
import {
	keyHash,
	consentsKey,
	endedKey,
	ownedKey,
	peopleKey,
	randomHex,
	type KeySpan,
	type RecordingPeople
} from '../src/lib/core/record/recording.ts';
import { camerasKey } from '../src/lib/core/record/camera-clips.ts';
import { ownerUsed } from './record/space.ts';
import { indexRecorded } from './record/recorded.ts';
import { STORYTELLER, type VoiceMember, type VoiceState } from '../src/lib/core/sync/room-voice.ts';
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
/** Which signed-in keys this recording has noted in the bucket's index (`indexSignedIn`). */
const INDEXED_KEY = 'voice-record-indexed';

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
			: await switched(ctx, env, state, message.on);
	if (next === state) return false;
	await saveRecord(ctx, env, state, next);
	return true;
}

/**
 * The Storyteller's switch. A new recording belongs to the paying member, and starts only while
 * their recordings leave room (record-rules.ts `full`); their space is read only then.
 */
async function switched(
	ctx: DurableObjectState,
	env: RecordEnv,
	state: RecordState,
	on: boolean
): Promise<RecordState> {
	const starts = on && !state.on && !state.recording && state.endedAt === undefined;
	const owner = starts ? await proPayer(ctx) : undefined;
	const used = owner && env.RECORDINGS ? await ownerUsed(env.RECORDINGS, owner) : undefined;
	return switchRecording(state, on, randomHex(), Date.now(), owner, used);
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
	if (next.recording?.owner && !same)
		await bucket.put(ownedKey(next.recording.owner, next.recording.id), '');
	if (next.recording && (!same || next.consents !== state.consents))
		await bucket.put(consentsKey(next.recording.id), JSON.stringify(next.consents), JSON_FILE);
	const filmed = (s: RecordState) => JSON.stringify(recordedCameras(s));
	// The last game's recording films nobody once the room has moved on.
	if (state.recording && !same) await bucket.put(camerasKey(state.recording.id), '[]', JSON_FILE);
	if (next.recording && (!same || filmed(next) !== filmed(state)))
		await bucket.put(camerasKey(next.recording.id), filmed(next), JSON_FILE);
	// The owner's whole download opens when the game ends (routes.ts opensAll): at Game over,
	// when another game takes its place, or when the room closes (recordGone).
	const end = (id: string, at: number) =>
		bucket.put(endedKey(id), JSON.stringify({ endedAt: at }), JSON_FILE);
	if (state.recording && !same && state.endedAt === undefined)
		await end(state.recording.id, Date.now());
	if (next.recording && next.endedAt !== undefined && (!same || state.endedAt === undefined))
		await end(next.recording.id, next.endedAt);
	// Game over taken back: the game goes on, so the download closes again.
	if (next.recording && same && next.endedAt === undefined && state.endedAt !== undefined)
		await bucket.delete(endedKey(next.recording.id));
}

/** The room is closing or expired: a recording still going ends with it. */
export async function recordGone(ctx: DurableObjectState, env: RecordEnv): Promise<void> {
	const state = await ctx.storage.get<RecordState>(STATE_KEY);
	if (!env.RECORDINGS || !state?.recording || state.endedAt !== undefined) return;
	await env.RECORDINGS.put(
		endedKey(state.recording.id),
		JSON.stringify({ endedAt: Date.now() }),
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
	room: RoomGame
): Promise<boolean> {
	if (!recordAvailable(env)) return false;
	return oneAtATime(ctx, () => applyGame(ctx, env, room));
}

/** What of the room the recording follows (room.ts RoomState). */
type RoomGame = { gameId?: string; ended?: { gameId: string }; hostKeyHash?: string };

async function applyGame(ctx: DurableObjectState, env: RecordEnv, room: RoomGame) {
	const state = await loadRecord(ctx);
	const now = Date.now();
	const over = !!room.gameId && room.ended?.gameId === room.gameId;
	const game = forGame(state, room.gameId, over, now);
	const proGone = game.on && !!game.recording?.owner && !(await proPayer(ctx));
	const stopped = proGone ? switchRecording(game, false, '', now) : game;
	const next = room.hostKeyHash ? handOver(stopped, room.hostKeyHash) : stopped;
	if (next === state) return false;
	await saveRecord(ctx, env, state, next);
	// Another device took the Storyteller's place: the old Storyteller key keeps what it heard.
	const handed = state.host !== undefined && next.host !== state.host;
	if (handed && next.recording) await retireKey(ctx, env, next.recording, STORYTELLER, now);
	return (
		handed ||
		next.optedIn !== state.optedIn ||
		next.cameras !== state.cameras ||
		next.on !== state.on
	);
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
	const keys = recording ? await keysFor(ctx, env, recording, sockets, names) : {};
	if (recording) await indexSignedIn(ctx, env, recording.id, state, sockets, keys);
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
				...(available && state.full && { full: state.full }),
				...(recording && keys[speaker] && { recording: { id: recording.id, key: keys[speaker] } })
			})
		);
	}
}

/**
 * Notes, by account, each key a signed-in person holds in a recording they said yes in
 * (recorded.ts), once: so they can delete what was recorded of them on any device, and it goes
 * with their account. Kept in the bucket, never in what anyone is sent.
 */
async function indexSignedIn(
	ctx: DurableObjectState,
	env: RecordEnv,
	id: string,
	state: RecordState,
	sockets: Sockets,
	keys: Record<string, string>
): Promise<void> {
	if (!env.RECORDINGS) return;
	const said = await ctx.storage.get<{ id: string; done: string[] }>(INDEXED_KEY);
	const done = new Set(said?.id === id ? said.done : []);
	const before = done.size;
	for (const { ws, speaker } of sockets) {
		const yes = state.optedIn.includes(speaker) || state.cameras.includes(speaker);
		const account = yes && keys[speaker] ? socketAccount(ctx, ws) : undefined;
		if (!account) continue;
		const hash = await keyHash(keys[speaker]);
		if (done.has(`${account} ${hash}`)) continue;
		await indexRecorded(env.RECORDINGS, account, id, hash);
		done.add(`${account} ${hash}`);
	}
	if (done.size !== before) await ctx.storage.put(INDEXED_KEY, { id, done: [...done] });
}

/**
 * The room's listen keys for one recording: each person's key now, since when (a Storyteller's
 * replacement starts at the handover), and the keys put aside, each with the part of the game it
 * holds (recording.ts KeySpan).
 */
interface StoredKeys {
	id: string;
	keys: Record<string, string>;
	names: Record<string, string>;
	since?: Record<string, number>;
	retired?: { hash: string; speaker: string; from?: number; until: number }[];
}

type Recording = { id: string; startedAt: number; owner?: string };

async function keysFor(
	ctx: DurableObjectState,
	env: RecordEnv,
	recording: Recording,
	sockets: Sockets,
	names: Record<string, string> | undefined
): Promise<Record<string, string>> {
	const stored = await ctx.storage.get<StoredKeys>(KEYS_KEY);
	const same = stored?.id === recording.id;
	const keys = same ? { ...stored.keys } : {};
	const known = { ...(same ? stored.names : {}), ...names };
	const fresh = sockets.filter(({ speaker }) => !keys[speaker]);
	for (const { speaker } of fresh) keys[speaker] = randomHex();
	if (same && !fresh.length && JSON.stringify(known) === JSON.stringify(stored.names)) return keys;
	const next: StoredKeys = { ...(same ? stored : {}), id: recording.id, keys, names: known };
	await ctx.storage.put(KEYS_KEY, next);
	await writePeople(env, recording, next);
	return keys;
}

/**
 * Puts `speaker`'s key aside at `now`: it keeps the part of the game up to now, and the next key
 * made for them (keysFor) holds only what comes after.
 */
async function retireKey(
	ctx: DurableObjectState,
	env: RecordEnv,
	recording: Recording,
	speaker: string,
	now: number
): Promise<void> {
	const stored = await ctx.storage.get<StoredKeys>(KEYS_KEY);
	const key = stored?.id === recording.id ? stored.keys[speaker] : undefined;
	if (!stored || !key) return;
	const keys = { ...stored.keys };
	delete keys[speaker];
	const from = stored.since?.[speaker];
	const next: StoredKeys = {
		...stored,
		keys,
		since: { ...stored.since, [speaker]: now },
		retired: [
			...(stored.retired ?? []),
			{ hash: await keyHash(key), speaker, ...(from !== undefined && { from }), until: now }
		]
	};
	await ctx.storage.put(KEYS_KEY, next);
	await writePeople(env, recording, next);
}

/** The bucket's people file: only each key's hash, never the key, and the owner's account. */
async function writePeople(env: RecordEnv, recording: Recording, stored: StoredKeys) {
	const people: RecordingPeople = {
		keys: {},
		names: stored.names,
		startedAt: recording.startedAt,
		...(recording.owner && { ownerAccount: recording.owner })
	};
	const spans: Record<string, KeySpan> = {};
	for (const [speaker, key] of Object.entries(stored.keys)) {
		const hash = await keyHash(key);
		people.keys[hash] = speaker;
		const from = stored.since?.[speaker];
		if (from !== undefined) spans[hash] = { from };
	}
	for (const { hash, speaker, from, until } of stored.retired ?? []) {
		people.keys[hash] = speaker;
		spans[hash] = { ...(from !== undefined && { from }), until };
	}
	if (Object.keys(spans).length) people.spans = spans;
	await env.RECORDINGS?.put(peopleKey(recording.id), JSON.stringify(people), JSON_FILE);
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
