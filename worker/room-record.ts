/**
 * Recording in a room's call (Pro; design:
 * https://claude.ai/artifact/25n6EwDJzSQS6aK4qLBRkM, Trevor picked A on 2026-12-18). It rides
 * transcription's path: the SFU streams each opted-in microphone to the room's Transcriber
 * (transcribe/room-transcriber.ts), which writes each spoken line to the RECORDINGS bucket with
 * the people who heard it live. Each person gets a listen key for the lines they heard; the
 * bucket keeps only a hash of it (people.json).
 */
import { lineReaders } from '../src/lib/core/transcribe/transcribe-rules.ts';
import { isAdult, type AccountEnv } from './account/objects.ts';
import { callHostId } from './call-host.ts';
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
import { accountOn, changedSeats, NO_ACCOUNT } from './record/seat-accounts.ts';
import {
	isCo,
	STORYTELLER,
	type VoiceMember,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';
import type { VoiceClientMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import { sendText } from './room-sockets.ts';

export interface RecordEnv {
	/** The recordings bucket (wrangler.jsonc), which deletes every object after 30 days. */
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
	return Boolean(env.RECORDINGS && env.ROOM_TRANSCRIBERS);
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
	// What is kept is kept for an account, and only the first Storyteller's is known by it.
	if (message.type === 'voice-record-me' && isCo(speaker)) return false;
	// Nothing hears the call while someone's own computer carries it.
	if (message.type === 'voice-record' && message.on && callHostId(ctx)) return false;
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
	// Only a game with Pro starts one (Trevor, 2026-12-22: "should be pro"); it is its owner's.
	if (starts && !owner) return state;
	const used = owner && env.RECORDINGS ? await ownerUsed(env.RECORDINGS, owner) : undefined;
	return switchRecording(state, on, randomHex(), Date.now(), owner, used);
}

const JSON_FILE = { httpMetadata: { contentType: 'application/json' } };

/** The room, as an index file in the bucket names it (recorded.ts recordingRooms). */
const roomOf = (ctx: DurableObjectState) => ({ customMetadata: { room: ctx.id.toString() } });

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
	// The index names this room, so deleting the owner's account reaches a game still going.
	if (next.recording?.owner && !same)
		await bucket.put(ownedKey(next.recording.owner, next.recording.id), '', roomOf(ctx));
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
	// It waits while someone's own computer carries the call, and says so, cameras included.
	const available = recordAvailable(env) && !callHostId(ctx);
	if (available) await followSeats(ctx, env, sockets);
	const state = await loadRecord(ctx);
	const recording = available ? state.recording : undefined;
	const { keys, accounts } = recording
		? await keysFor(ctx, env, recording, sockets, names)
		: { keys: {}, accounts: {} };
	if (recording) await indexSignedIn(ctx, env, recording.id, state, keys, accounts);
	for (const { ws, speaker } of sockets) {
		// A key goes only to a socket signed in to the account it was made for.
		const key =
			keys[speaker] && accounts[speaker] === accountOn(ctx, ws) ? keys[speaker] : undefined;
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
				...(recording && key && { recording: { id: recording.id, key } })
			})
		);
	}
}

/**
 * Notes, by account, each key made for a signed-in person in a recording they said yes in
 * (recorded.ts), once: so they can delete what was recorded of them on any device, and it goes
 * with their account. Kept in the bucket, never in what anyone is sent.
 */
async function indexSignedIn(
	ctx: DurableObjectState,
	env: RecordEnv,
	id: string,
	state: RecordState,
	keys: Record<string, string>,
	accounts: Record<string, string>
): Promise<void> {
	if (!env.RECORDINGS) return;
	const said = await ctx.storage.get<{ id: string; done: string[] }>(INDEXED_KEY);
	const done = new Set(said?.id === id ? said.done : []);
	const before = done.size;
	for (const [speaker, key] of Object.entries(keys)) {
		const yes = state.optedIn.includes(speaker) || state.cameras.includes(speaker);
		const account = accounts[speaker];
		if (!yes || !account) continue;
		const hash = await keyHash(key);
		if (done.has(`${account} ${hash}`)) continue;
		await indexRecorded(env.RECORDINGS, account, id, hash, ctx.id.toString());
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
	/** The account each key now was made for (NO_ACCOUNT for someone not signed in). */
	accounts?: Record<string, string>;
	retired?: { hash: string; speaker: string; from?: number; until: number }[];
}

type Recording = { id: string; startedAt: number; owner?: string };

async function keysFor(
	ctx: DurableObjectState,
	env: RecordEnv,
	recording: Recording,
	sockets: Sockets,
	names: Record<string, string> | undefined
): Promise<{ keys: Record<string, string>; accounts: Record<string, string> }> {
	const stored = await ctx.storage.get<StoredKeys>(KEYS_KEY);
	const same = stored?.id === recording.id;
	const keys = same ? { ...stored.keys } : {};
	const accounts = same ? { ...stored.accounts } : {};
	const known = { ...(same ? stored.names : {}), ...names };
	// Made for a socket still open: one closing may be the last person on that place.
	const fresh = sockets.filter(
		({ ws, speaker }) => !keys[speaker] && ws.readyState === WebSocket.OPEN
	);
	for (const { ws, speaker } of fresh) {
		if (keys[speaker]) continue;
		keys[speaker] = randomHex();
		accounts[speaker] = accountOn(ctx, ws);
	}
	if (same && !fresh.length && JSON.stringify(known) === JSON.stringify(stored.names))
		return { keys, accounts };
	const next: StoredKeys = {
		...(same ? stored : {}),
		id: recording.id,
		keys,
		accounts,
		names: known
	};
	await ctx.storage.put(KEYS_KEY, next);
	await writePeople(ctx, env, recording, next);
	return { keys, accounts };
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
	const accounts = { ...stored.accounts };
	delete accounts[speaker];
	const from = stored.since?.[speaker];
	const next: StoredKeys = {
		...stored,
		keys,
		accounts,
		since: { ...stored.since, [speaker]: now },
		retired: [
			...(stored.retired ?? []),
			{ hash: await keyHash(key), speaker, ...(from !== undefined && { from }), until: now }
		]
	};
	await ctx.storage.put(KEYS_KEY, next);
	await writePeople(ctx, env, recording, next);
}

/**
 * Someone else is signed in on a person's place now, or they signed out (seat-accounts.ts): the
 * yes they gave was theirs, so it goes, and their key is put aside with what it heard. The next
 * key is made for whoever is there now.
 */
async function followSeats(ctx: DurableObjectState, env: RecordEnv, sockets: Sockets) {
	const stored = await ctx.storage.get<StoredKeys>(KEYS_KEY);
	if (!stored?.accounts) return;
	const speakers = sockets.map(({ speaker }) => speaker).filter((speaker) => stored.keys[speaker]);
	const changed = changedSeats(ctx, speakers, stored.accounts);
	if (changed.length) await oneAtATime(ctx, () => leaveSeats(ctx, env, changed));
}

/** Each of `speakers` says no and their key is put aside. */
async function leaveSeats(
	ctx: DurableObjectState,
	env: RecordEnv,
	speakers: readonly string[]
): Promise<boolean> {
	const state = await loadRecord(ctx);
	const now = Date.now();
	const no = { voice: false, camera: false, adult: false };
	let next = state;
	for (const speaker of speakers)
		if (next.optedIn.includes(speaker) || next.cameras.includes(speaker))
			next = chooseOwn(next, speaker, no, now);
	if (next !== state) await saveRecord(ctx, env, state, next);
	if (next.recording)
		for (const speaker of speakers) await retireKey(ctx, env, next.recording, speaker, now);
	return next !== state || speakers.length > 0;
}

/**
 * An account was deleted (account/delete.ts) while this room may still record it: whoever was
 * recorded under it is no longer, and their key goes aside, so nothing more of them is noted
 * under an account nobody can delete with. A recording it owned is dropped, as it is about to
 * be deleted: the game goes on unrecorded, and Record starts a new one, with a new owner, asking
 * everyone again. A new yes on its sockets can't count (checkedChoice: the account is no longer
 * 18 or over). `true` when the call's streams may change.
 */
export async function recordAccountGone(
	ctx: DurableObjectState,
	env: RecordEnv & { ROOM_TRANSCRIBERS?: unknown },
	account: string
): Promise<boolean> {
	if (!recordAvailable(env) || account === NO_ACCOUNT) return false;
	return oneAtATime(ctx, async () => {
		const state = await loadRecord(ctx);
		const stored = await ctx.storage.get<StoredKeys>(KEYS_KEY);
		const theirs = Object.entries(
			stored?.id === state.recording?.id ? (stored?.accounts ?? {}) : {}
		)
			.filter(([, made]) => made === account)
			.map(([speaker]) => speaker);
		const owned = state.recording?.owner === account;
		if (owned) return dropRecording(ctx, env, state);
		return theirs.length > 0 && leaveSeats(ctx, env, theirs);
	});
}

/** What a room stops recording: an account deleted, or a recording an admin took down. */
export type TakenDown = { account: string } | { recording: string };

/**
 * An account deleted (`recordAccountGone`), or a reported recording an admin took down while
 * its game may still write to it: the room drops it as it does an owner's. `true` when the
 * call's streams may change.
 */
export async function recordTakenDown(
	ctx: DurableObjectState,
	env: RecordEnv & { ROOM_TRANSCRIBERS?: unknown },
	what: TakenDown
): Promise<boolean> {
	if ('account' in what) return recordAccountGone(ctx, env, what.account);
	if (!recordAvailable(env)) return false;
	return oneAtATime(ctx, async () => {
		const state = await loadRecord(ctx);
		return state.recording?.id === what.recording && dropRecording(ctx, env, state);
	});
}

/**
 * Forgets the game's recording with every key and yes for it; the room's game and Storyteller
 * stay. Ending it instead would let taking Game over back carry it on (forGame).
 */
async function dropRecording(ctx: DurableObjectState, env: RecordEnv, state: RecordState) {
	const next: RecordState = { ...newRecordState(), game: state.game, host: state.host };
	await saveRecord(ctx, env, state, next);
	await ctx.storage.delete([KEYS_KEY, INDEXED_KEY]);
	return true;
}

/** The bucket's people file: only each key's hash, never the key, and the owner's account. */
async function writePeople(
	ctx: DurableObjectState,
	env: RecordEnv,
	recording: Recording,
	stored: StoredKeys
) {
	const people: RecordingPeople = {
		keys: {},
		names: stored.names,
		startedAt: recording.startedAt,
		room: ctx.id.toString(),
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
