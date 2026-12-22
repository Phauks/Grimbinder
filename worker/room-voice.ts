/**
 * A room's voice and video call (spike for online play, see room-voice.ts). The room decides
 * who receives whose tracks and asks Cloudflare's Realtime SFU for them on each device's
 * session; a device only answers the offers it is sent, so it can't choose to listen in.
 * Everything runs one step at a time per room: each SFU session must finish one offer and
 * answer before the next change (developers.cloudflare.com/realtime/sfu/api/).
 */
import {
	allToTown,
	communicationOf,
	hasCall,
	hasMedia,
	setMovementLocked,
	STORYTELLER,
	switchCall,
	closeRoom,
	lockRoom,
	moveTo,
	openRoom,
	setCall,
	setPhase,
	setRoomCap,
	setRoomCount,
	voiceView,
	type VoiceMember,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';
import { movesBetween, withMoves, type VoiceMove } from '../src/lib/core/sync/room-voice-moves.ts';
import {
	canReceive,
	markEmpty,
	nextEmptyRetry,
	noChanges,
	onlySending,
	pullChanges,
	wantedTracks,
	type Publication,
	type Pull,
	type Unseen
} from '../src/lib/core/sync/room-voice-pulls.ts';
import {
	parseVoiceMessage,
	storytellerOnly,
	type VoiceClientMessage,
	type VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { namesOf, picturesOf, rosterOf, seatsOf, voiceRosterKey } from './room-voice-roster.ts';
import { canChat, canSpectatorChat, messageable } from '../src/lib/core/sync/room-chat.ts';
import {
	allowedTracks,
	isRemoved,
	parseModerationMessage,
	type VoiceModeration
} from '../src/lib/core/sync/room-voice-moderation.ts';
import {
	loadModeration,
	MODERATION_KEY,
	moderationMessage,
	tellModeration
} from './room-voice-moderation.ts';
import { relayChat } from './room-chat.ts';
import { iceServers, sfuOf, SfuError, type RealtimeEnv, type Sfu } from './realtime-sfu.ts';
import { voiceBudget } from './voice-budget.ts';
import { hasRoomToWatch, type BudgetLevel } from '../src/lib/core/sync/voice-limits.ts';
import { sendText, type Attachment } from './room-sockets.ts';
import {
	deliverLine,
	isListenSwitch,
	noteCleanupRetry,
	notePullCleanupRetry,
	reconcileStreams,
	tellTranscribing,
	transcribeMessage,
	transcriptReaders,
	type ListenSwitch,
	type TranscribeRoomEnv
} from './room-transcribe.ts';
import { recordReaders } from './room-record.ts';
import { closeRetiredSessions } from './room-voice-cleanup.ts';
import type { TranscriptLine } from '../src/lib/core/transcribe/transcriber.ts';
import { isRoomTrackCompatible, selectRoomVideoCodec, type VideoCodec, type VideoCodecParticipant } from '../src/lib/core/sync/room-voice-codecs.ts';

/** What the room keeps of its SFU sessions, under one storage key so it changes all at once. */
interface SfuState {
	/** Each speaker's session and published tracks. */
	pubs: Record<string, Publication>;
	/** What each speaker's device receives now. */
	pulls: Record<string, Pull[]>;
	/** Tracks offered to a device that hasn't answered yet. */
	pending: Record<string, Pull[]>;
	/** Devices whose tracks changed while they had an offer unanswered: looked at again after. */
	dirty: Record<string, true>;
	/** Publisher-side mids awaiting forced closure after a speaker's session was retired. */
	retiring?: Record<string, string[]>;
	/** The one face each device shows big, by speaker id. */
	spotlight?: Record<string, string>;
	/** Faces each device can't see now, by speaker id (`voice-unseen`). */
	unseen?: Record<string, Unseen>;
	/** Speakers' advertised video encoder/decoder capabilities, retained across session replacement. */
	codecCapabilities?: Record<string, { send: VideoCodec[]; receive: VideoCodec[] }>;
	/** The codec currently negotiated by this room's active participants. */
	roomCodec?: VideoCodec;
	/** Speakers whose camera picture everyone shows mirrored (`voice-mirror`). */
	mirrored?: Record<string, true>;
}

const VOICE_KEY = 'voice';
const SFU_KEY = 'voice-sfu';
const MOVES_KEY = 'voice-moves';

export interface VoiceHost {
	ctx: DurableObjectState;
	env: RealtimeEnv & TranscribeRoomEnv;
}

type Speaking = Extract<Attachment, { role: 'host' } | { role: 'player' }>;

const speakerOf = (who: Speaking) => (who.role === 'host' ? STORYTELLER : who.memberId);

/** One voice step at a time per room. */
const queues = new WeakMap<DurableObjectState, Promise<void>>();
/**
 * Transcription streams get a queue of their own: a track request to the SFU can take seconds
 * while phones connect, and switching transcription on shouldn't wait behind it.
 */
const streamQueues = new WeakMap<DurableObjectState, Promise<void>>();

function serial(
	ctx: DurableObjectState,
	step: () => Promise<void>,
	on: WeakMap<DurableObjectState, Promise<void>> = queues
): Promise<void> {
	const next = (on.get(ctx) ?? Promise.resolve()).then(step, step);
	on.set(
		ctx,
		next.catch(() => {})
	);
	return next;
}

function send(ws: WebSocket, message: VoiceServerMessage): void {
	sendText(ws, JSON.stringify(message));
}

/** The sockets that asked for voice, with their speaker ids. */
function voiceSockets(ctx: DurableObjectState): { ws: WebSocket; speaker: string }[] {
	const found: { ws: WebSocket; speaker: string }[] = [];
	for (const ws of ctx.getWebSockets()) {
		const who = ws.deserializeAttachment() as Attachment | null;
		if ((who?.role === 'host' || who?.role === 'player') && who.voice) {
			found.push({ ws, speaker: speakerOf(who) });
		}
	}
	return found;
}

function toSpeaker(ctx: DurableObjectState, speaker: string, message: VoiceServerMessage): void {
	for (const socket of voiceSockets(ctx)) if (socket.speaker === speaker) send(socket.ws, message);
}

/** Tells every voice socket, or just `ws`, whose camera pictures to show mirrored. */
function tellMirrors(ctx: DurableObjectState, state: SfuState, ws?: WebSocket): void {
	const message: VoiceServerMessage = {
		type: 'voice-mirrors',
		speakers: Object.keys(state.mirrored ?? {})
	};
	if (ws) return send(ws, message);
	for (const socket of voiceSockets(ctx)) send(socket.ws, message);
}

async function loadSfu(ctx: DurableObjectState): Promise<SfuState> {
	return (
		(await ctx.storage.get<SfuState>(SFU_KEY)) ?? { pubs: {}, pulls: {}, pending: {}, dirty: {} }
	);
}

/** Recalculates the common codec after a participant leaves; each room is independent. */
async function refreshRoomCodec(ctx: DurableObjectState): Promise<void> {
	const state = await loadSfu(ctx);
	// Include listen-only sockets too: they still decode everyone else's video and can force
	// a downgrade even though they have no publisher session in state.pubs.
	const participants: VideoCodecParticipant[] = voiceSockets(ctx).map(({ speaker }) => {
		const capabilities = state.codecCapabilities?.[speaker] ?? {
			send: ['vp8'] as VideoCodec[],
			receive: ['vp8'] as VideoCodec[]
		};
		const sendsVideo = (state.pubs[speaker]?.tracks ?? []).some((track) => track.kind === 'video');
		return {
			send: capabilities.send,
			receive: capabilities.receive,
			sendsVideo
		};
	});
	const selected = selectRoomVideoCodec(participants);
	if (state.roomCodec === selected) return;
	state.roomCodec = selected;
	await ctx.storage.put(SFU_KEY, state);
	for (const socket of voiceSockets(ctx))
		send(socket.ws, { type: 'voice-codec', codec: selected ?? null });
}

/** Tells every voice socket what it may know of the voice room. */
function tellViews(ctx: DurableObjectState, voice: VoiceState | undefined, room: RoomState): void {
	const roster = rosterOf(room);
	const names = namesOf(room);
	const pictures = picturesOf(room);
	const seats = seatsOf(room);
	for (const { ws, speaker } of voiceSockets(ctx)) {
		if (!voice) {
			send(ws, { type: 'voice-view', on: false, names, pictures, seats, you: speaker });
			continue;
		}
		const view = voiceView(voice, roster, speaker);
		const everyone = [...new Set(voiceSockets(ctx).map((s) => s.speaker))];
		const privateTo = messageable(voice, roster, speaker, everyone);
		send(ws, {
			type: 'voice-view',
			on: true,
			view,
			names,
			pictures,
			seats,
			you: speaker,
			...(canChat(voice, roster, speaker) && { chat: true as const }),
			...(voice.noVoice && { noVoice: true as const }),
			...(voice.noVideo && { noVideo: true as const }),
			...(voice.noChat && { noChat: true as const }),
			...(canSpectatorChat(voice, roster, speaker) && { spectatorChat: true as const }),
			...(privateTo.length > 0 && { privateTo })
		});
	}
}

/**
 * A device turned its camera or microphone on or off: whether that changed anything. Back on,
 * its tracks of that kind may be asked for again at once.
 */
function switchTrack(pub: Publication, type: 'voice-camera' | 'voice-mic', on: boolean): boolean {
	const flag = type === 'voice-camera' ? 'cameraOff' : 'micOff';
	if (!pub[flag] === on) return false;
	if (on) {
		delete pub[flag];
		const kind = type === 'voice-camera' ? 'video' : 'audio';
		for (const track of pub.tracks) if (track.kind === kind) delete pub.empty?.[track.name];
	} else pub[flag] = true;
	return true;
}

/**
 * Brings one device's received tracks up to date: closes what it may no longer receive at
 * once, and offers what it now may. Skipped (and marked) while it owes an answer.
 */
async function syncOne(
	ctx: DurableObjectState,
	sfu: Sfu,
	state: SfuState,
	voice: VoiceState,
	roster: VoiceMember[],
	speaker: string,
	mod: VoiceModeration | undefined,
	level: BudgetLevel
): Promise<boolean> {
	const pub = state.pubs[speaker];
	if (!pub) return false;
	if (state.pending[speaker]) {
		state.dirty[speaker] = true;
		return false;
	}
	const have = state.pulls[speaker] ?? [];
	// Its `voice-connected` brings it back here once its connection is up.
	if (!canReceive(pub, have)) return false;
	// The Storyteller's moderation (room-voice-moderation.ts) on top of who would hear whom.
	const wanted = allowedTracks(
		mod,
		state.pubs,
		speaker,
		affordable(
			wantedTracks(
				voice,
				roster,
				state.pubs,
				speaker,
				state.spotlight?.[speaker],
				state.unseen?.[speaker]
			),
			state,
			level
		)
	).filter((track) => {
		const kind = state.pubs[track.speaker]?.tracks.find((published) => published.name === track.track)?.kind;
		return kind !== 'video' && kind !== 'audio' ? true : isRoomTrackCompatible(state.roomCodec, kind);
	});
	const changes = onlySending(pullChanges(have, wanted), state.pubs, Date.now());
	if (noChanges(changes)) return false;
	let closeFailed = false;
	if (changes.close.length) {
		const requested = changes.close.map((pull) => pull.mid);
		const { closed, failed } = await sfu.close(pub.sessionId, requested);
		closeFailed = failed.length > 0;
		if (closed.length) {
			const confirmed = new Set(closed);
			state.pulls[speaker] = have.filter((pull) => !confirmed.has(pull.mid));
			toSpeaker(ctx, speaker, { type: 'voice-closed', mids: closed });
		}
		// Keep failed mids in durable state. A durable alarm retries even without another room event;
		// never tell the client a track stopped until the SFU confirms it. Do not add replacement
		// subscriptions until every revocation is confirmed, or a move can briefly hear both rooms.
		if (closeFailed) return true;
	}
	if (changes.relayer.length) {
		await sfu.setLayers(
			pub.sessionId,
			changes.relayer.map(({ pull, layer }) => ({ mid: pull.mid, rid: layer }))
		);
		const swapped = new Map(changes.relayer.map(({ pull, layer }) => [pull.mid, layer]));
		state.pulls[speaker] = (state.pulls[speaker] ?? []).map((pull) =>
			swapped.has(pull.mid) ? { ...pull, layer: swapped.get(pull.mid) } : pull
		);
	}
	if (changes.add.length) {
		const result = await sfu.pull(
			pub.sessionId,
			changes.add.map((t) => ({ sessionId: t.sessionId, trackName: t.track, rid: t.layer }))
		);
		const offered: Pull[] = [];
		changes.add.forEach((wanted, i) => {
			const got = result.tracks[i];
			const from = state.pubs[wanted.speaker];
			if (got?.errorCode === 'empty_track_error' && from) markEmpty(from, wanted.track, Date.now());
			else if (got?.mid && !got.errorCode) delete from?.empty?.[wanted.track];
			if (got?.mid && !got.errorCode) {
				const pull: Pull = { speaker: wanted.speaker, track: wanted.track, mid: got.mid };
				if (wanted.layer) pull.layer = wanted.layer;
				offered.push(pull);
			}
		});
		if (result.offer && offered.length) {
			state.pending[speaker] = offered;
			toSpeaker(ctx, speaker, { type: 'voice-offer', sdp: result.offer, tracks: offered });
		}
	}
	return closeFailed;
}

/**
 * What the account's data this month allows of `wanted` (voice-limits.ts): everything, voice
 * only, or nothing.
 */
function affordable<T extends { speaker: string; track: string }>(
	wanted: T[],
	state: SfuState,
	level: BudgetLevel
): T[] {
	if (level === 'ok') return wanted;
	if (level === 'stop') return [];
	return wanted.filter(
		(want) =>
			state.pubs[want.speaker]?.tracks.find((track) => track.name === want.track)?.kind !== 'video'
	);
}

/** Tells every device in the call that the data limit changed what it receives. */
function tellLevel(ctx: DurableObjectState, state: SfuState, level: BudgetLevel): void {
	const message: VoiceServerMessage =
		level === 'stop'
			? { type: 'voice-unavailable', reason: 'budget' }
			: level === 'ok'
				? { type: 'voice-cameras-on' }
				: { type: 'voice-cameras-off' };
	for (const speaker of Object.keys(state.pubs)) toSpeaker(ctx, speaker, message);
}

const LEVEL_KEY = 'voice-level';

/** Retires every live session when voice is switched fully off. */
async function retireAll(host: VoiceHost, sfu: Sfu): Promise<boolean> {
	const state = await loadSfu(host.ctx);
	for (const [speaker, publication] of Object.entries(state.pubs)) {
		const mids = [
			...publication.tracks.flatMap((track) => (track.mid ? [track.mid] : [])),
			...(state.pulls[speaker] ?? []).map((pull) => pull.mid),
			...(state.pending[speaker] ?? []).map((pull) => pull.mid)
		];
		if (mids.length)
			state.retiring = { ...state.retiring, [publication.sessionId]: [...new Set(mids)] };
	}
	state.pubs = {};
	state.pulls = {};
	state.pending = {};
	state.dirty = {};
	state.spotlight = {};
	state.unseen = {};
	state.mirrored = {};
	const failed = await cleanupRetiring(host.ctx, sfu, state);
	await notePullCleanupRetry(host.ctx, failed);
	return failed;
}

/**
 * Stops publications on sessions removed from discovery. Keep failed mids durably so an alarm
 * can retry even when the participant never reconnects; already-closed mids are idempotent.
 */
async function cleanupRetiring(
	ctx: DurableObjectState,
	sfu: Sfu,
	state: SfuState
): Promise<boolean> {
	const retiring = Object.entries(state.retiring ?? {});
	if (!retiring.length) return false;
	const result = await closeRetiredSessions(
		state.retiring ?? {},
		(sessionId, mids) => sfu.close(sessionId, mids),
		(sessionId, error) =>
			console.error('SFU retired publication cleanup failed', sessionId, String(error))
	);
	state.retiring = result.retiring;
	await ctx.storage.put(SFU_KEY, state);
	return result.failed;
}

async function syncAll(host: VoiceHost, sfu: Sfu, room: RoomState): Promise<void> {
	const voice = await host.ctx.storage.get<VoiceState>(VOICE_KEY);
	const state = await loadSfu(host.ctx);
	const mod = await loadModeration(host.ctx);
	let cleanupFailed = await cleanupRetiring(host.ctx, sfu, state);
	if (voice) {
		const roster = rosterOf(room);
		const { level } = await voiceBudget(host.env);
		// Said once per change, not on every sync.
		if ((await host.ctx.storage.get<BudgetLevel>(LEVEL_KEY)) !== level) {
			await host.ctx.storage.put(LEVEL_KEY, level);
			tellLevel(host.ctx, state, level);
		}
		// Every phone's session at once: the SFU lets different sessions change side by side, and
		// adding tracks to one can take seconds (measured Dec 17: 8 s each), so one after another
		// held up every phone, and every message the room had queued, for the sum of them.
		const closeResults = await Promise.all(
			Object.keys(state.pubs).map(async (speaker) => {
				try {
					return await syncOne(host.ctx, sfu, state, voice, roster, speaker, mod, level);
				} catch (error) {
					// 425: the SFU isn't ready for that session yet; its `voice-connected` retries.
					if (error instanceof SfuError && error.status === 425) return false;
					console.error('voice sync', speaker, String(error));
					// A failed close request may have reached Cloudflare despite a lost response.
					// Retry reconciliation rather than assuming the old subscriptions are gone.
					return true;
				}
			})
		);
		cleanupFailed ||= closeResults.some(Boolean);
	}
	await notePullCleanupRetry(host.ctx, cleanupFailed);
	await host.ctx.storage.put(SFU_KEY, state);
	host.ctx.waitUntil(streamsFor(host, sfu, room));
	retryEmpty(host, sfu, room, nextEmptyRetry(state.pubs));
}

/** The room each call's last sync saw, so a timed retry follows later joins and moves. */
const lastRoom = new WeakMap<DurableObjectState, RoomState>();
const retrying = new WeakSet<DurableObjectState>();

/** Asks again for tracks the SFU called empty once they may be, unless a sync already will. */
function retryEmpty(host: VoiceHost, sfu: Sfu, room: RoomState, at: number | undefined): void {
	lastRoom.set(host.ctx, room);
	if (at === undefined || retrying.has(host.ctx)) return;
	retrying.add(host.ctx);
	setTimeout(
		() => {
			retrying.delete(host.ctx);
			void serial(host.ctx, async () => {
				const voice = await host.ctx.storage.get<VoiceState>(VOICE_KEY);
				const latest = lastRoom.get(host.ctx);
				if (voice && hasMedia(voice) && latest) await syncAll(host, sfu, latest);
			}).catch((error: unknown) => console.error('voice retry', String(error)));
		},
		Math.max(0, at - Date.now()) + 100
	);
}

/**
 * Starts and stops transcription streams to match the call as it is when the step runs
 * (room-transcribe.ts), on the streams' own queue. `off`: the call is ending, stop them all.
 */
function streamsFor(host: VoiceHost, sfu: Sfu, room: RoomState, off = false): Promise<void> {
	return serial(
		host.ctx,
		async () => {
			try {
				const voice = off ? undefined : await host.ctx.storage.get<VoiceState>(VOICE_KEY);
				const { pubs } = await loadSfu(host.ctx);
				if (await reconcileStreams(host.ctx, host.env, sfu, voice, rosterOf(room), pubs))
					await tellTranscribing(host.ctx, host.env, voiceSockets(host.ctx), namesOf(room));
			} catch (error) {
				console.error('transcribe sync', String(error));
				await noteCleanupRetry(host.ctx, true);
			}
		},
		streamQueues
	);
}

/** Retries stale transcription adapters after a Durable Object alarm, even if nobody returns. */
export async function retryVoiceCleanup(
	host: VoiceHost,
	room: RoomState,
	off = false
): Promise<void> {
	const sfu = sfuOf(host.env);
	if (!sfu) {
		const streams =
			(await host.ctx.storage.get<Record<string, { adapterId: string }>>('voice-transcribe-streams')) ??
			{};
		await noteCleanupRetry(host.ctx, Object.keys(streams).length > 0);
		const pullRetry = await host.ctx.storage.get<number>('voice-pull-retry-at');
		if (pullRetry !== undefined) await notePullCleanupRetry(host.ctx, true);
		return;
	}
	if (off) {
		// Serialize shutdown with joins, moves, and moderation so no concurrent sync can
		// recreate pulls after the full session-retirement snapshot has been taken.
		await serial(host.ctx, async () => {
			await retireAll(host, sfu);
		});
	} else {
		await serial(host.ctx, async () => {
			const voice = await host.ctx.storage.get<VoiceState>(VOICE_KEY);
			if (voice && hasMedia(voice)) await syncAll(host, sfu, room);
			else {
				const state = await loadSfu(host.ctx);
				const failed = await cleanupRetiring(host.ctx, sfu, state);
				await notePullCleanupRetry(host.ctx, failed);
			}
		});
	}
	await streamsFor(host, sfu, room, off);
}

/** What the room's Transcriber asks the Room: who hears a speaker now, or a finished line. */
export type TranscriptAsk =
	{ speaker: string; record?: boolean } | { line: TranscriptLine; atStart: string[] };

/**
 * Answers the room's Transcriber (through the Room's `transcript`): who reads what a speaker
 * says now, or sends a finished line to those who heard it from start to end.
 */
export async function transcriptCall(
	ctx: DurableObjectState,
	room: RoomState | undefined,
	ask: TranscriptAsk
): Promise<string[]> {
	if (!room) return [];
	const speaker = 'line' in ask ? ask.line.speaker : ask.speaker;
	const voice = await ctx.storage.get<VoiceState>(VOICE_KEY);
	const inCall = Object.keys((await loadSfu(ctx)).pubs);
	if ('record' in ask && ask.record)
		return recordReaders(ctx, voice, rosterOf(room), inCall, speaker);
	const readers = await transcriptReaders(ctx, voice, rosterOf(room), inCall, speaker);
	if ('line' in ask) await deliverLine(voiceSockets(ctx), ask.line, ask.atStart, readers);
	return readers;
}

/** Forgets a speaker's session: everyone stops receiving its tracks. */
async function drop(
	host: VoiceHost,
	sfu: Sfu | undefined,
	room: RoomState,
	speaker: string,
	refreshCodec = false
): Promise<void> {
	const state = await loadSfu(host.ctx);
	const publication = state.pubs[speaker];
	// A normal voice-leave keeps the room socket and codec advertisement alive so the person
	// can rejoin without reconnecting. Forget capabilities only after their last socket is gone.
	if (refreshCodec && !voiceSockets(host.ctx).some((socket) => socket.speaker === speaker))
		delete state.codecCapabilities?.[speaker];
	if (!publication) {
		if (refreshCodec) {
			await host.ctx.storage.put(SFU_KEY, state);
			await refreshRoomCodec(host.ctx);
		}
		return;
	}
	const mids = [
		...publication.tracks.flatMap((track) => (track.mid ? [track.mid] : [])),
		...(state.pulls[speaker] ?? []).map((pull) => pull.mid),
		...(state.pending[speaker] ?? []).map((pull) => pull.mid)
	];
	if (mids.length)
		state.retiring = { ...state.retiring, [publication.sessionId]: [...new Set(mids)] };
	delete state.pubs[speaker];
	delete state.pulls[speaker];
	delete state.pending[speaker];
	delete state.dirty[speaker];
	delete state.spotlight?.[speaker];
	delete state.unseen?.[speaker];
	const wasMirrored = state.mirrored?.[speaker];
	delete state.mirrored?.[speaker];
	await host.ctx.storage.put(SFU_KEY, state);
	if (wasMirrored) tellMirrors(host.ctx, state);
	if (sfu) await syncAll(host, sfu, room);
	if (refreshCodec) await refreshRoomCodec(host.ctx);
}

/** Changes the voice room (the Storyteller's controls and moves); `undefined` when not allowed. */
function changed(
	voice: VoiceState,
	roster: VoiceMember[],
	speaker: string,
	message: VoiceClientMessage
): VoiceState | undefined {
	switch (message.type) {
		case 'voice-move': {
			const st = speaker === STORYTELLER;
			const who = st && message.member ? message.member : speaker;
			return moveTo(voice, roster, who, message.room, st);
		}
		case 'voice-phase':
			return setPhase(voice, message.phase);
		case 'voice-open-room':
			return openRoom(voice, crypto.randomUUID().slice(0, 8), message.name, message.cap);
		case 'voice-close-room':
			return closeRoom(voice, message.room);
		case 'voice-rooms':
			return setRoomCount(
				voice,
				message.count,
				() => crypto.randomUUID().slice(0, 8),
				(n) => `Room ${n}`
			);
		case 'voice-room-cap':
			return setRoomCap(voice, message.room, message.cap);
		case 'voice-lock-room':
			return lockRoom(voice, message.room, message.locked);
		case 'voice-all-to-town':
			return allToTown(voice);
		case 'voice-movement':
			return setMovementLocked(voice, !message.free);
		case 'voice-call':
			return setCall(voice, roster, message.members);
		case 'voice-listen':
			return { ...voice, storytellerListens: message.on ? true : undefined };
		case 'voice-spectators':
			return { ...voice, spectatorsSpeak: message.on ? true : undefined };
		case 'voice-communication': {
			const deadSilent = message.deadSpeak === false ? true : undefined;
			return { ...voice, communication: message.rules, deadSilent };
		}
		default:
			return undefined;
	}
}

/** A voice message from a device in the room. */
export function voiceMessage(
	host: VoiceHost,
	ws: WebSocket,
	who: Speaking,
	raw: unknown,
	room: RoomState
): Promise<void> {
	const speaker = speakerOf(who);
	// The Storyteller's moderation and camera reports: room-voice-moderation.ts.
	const moderation = parseModerationMessage(raw);
	if (moderation) {
		return serial(host.ctx, async () => {
			const sfu = sfuOf(host.env);
			await moderationMessage(
				host.ctx,
				rosterOf(room),
				voiceSockets(host.ctx),
				speaker,
				moderation,
				{
					drop: (member) => drop(host, sfu, room, member, true),
					resync: async () => {
						if (sfu) await syncAll(host, sfu, room);
					}
				}
			);
		});
	}
	const message = parseVoiceMessage(raw);
	if (!message || (storytellerOnly(message) && speaker !== STORYTELLER)) return Promise.resolve();
	// Room chat needs no SFU and doesn't wait behind its calls.
	if (
		message.type === 'voice-chat' ||
		message.type === 'voice-chat-edit' ||
		message.type === 'voice-chat-react'
	) {
		return Promise.all([
			host.ctx.storage.get<VoiceState>(VOICE_KEY),
			loadModeration(host.ctx)
		]).then(([voice, mod]) =>
			relayChat(
				host.ctx,
				// Someone out of the call can't type, nor read what others type.
				isRemoved(mod, speaker) ? undefined : voice,
				rosterOf(room),
				voiceSockets(host.ctx).filter((s) => !isRemoved(mod, s.speaker)),
				ws,
				speaker,
				message
			)
		);
	}
	if (isListenSwitch(message)) {
		return transcribeStep(host, speaker, message, room);
	}
	return serial(host.ctx, () => voiceStep(host, ws, who, message, speaker, room));
}

/** Transcription's switches: saved at once, streams changed on their own queue. */
async function transcribeStep(
	host: VoiceHost,
	speaker: string,
	message: ListenSwitch,
	room: RoomState
): Promise<void> {
	const sfu = sfuOf(host.env);
	if (!sfu || !(await host.ctx.storage.get<VoiceState>(VOICE_KEY))) return;
	if (!(await transcribeMessage(host.ctx, host.env, speaker, message))) return;
	await tellTranscribing(host.ctx, host.env, voiceSockets(host.ctx), namesOf(room));
	await streamsFor(host, sfu, room);
}

async function voiceStep(
	host: VoiceHost,
	ws: WebSocket,
	who: Speaking,
	message: VoiceClientMessage,
	speaker: string,
	room: RoomState
): Promise<void> {
	{
		const sfu = sfuOf(host.env);
		const { ctx } = host;
		const voice = await ctx.storage.get<VoiceState>(VOICE_KEY);
		try {
			if (message.type === 'voice-ready') {
				ws.serializeAttachment({ ...who, voice: true } satisfies Attachment);
				const codecState = await loadSfu(ctx);
				const advertised = message.codecs ?? { send: ['vp8'], receive: ['vp8'] };
				codecState.codecCapabilities = {
					...codecState.codecCapabilities,
					[speaker]: advertised
				};
				const participants: VideoCodecParticipant[] = voiceSockets(ctx).map(({ speaker: member }) => {
					const capabilities = codecState.codecCapabilities?.[member] ?? {
						send: ['vp8'] as VideoCodec[],
						receive: ['vp8'] as VideoCodec[]
					};
					const sendsVideo = (codecState.pubs[member]?.tracks ?? []).some(
						(track) => track.kind === 'video'
					);
					return {
						send: capabilities.send,
						receive: capabilities.receive,
						sendsVideo
					};
				});
				const selected = selectRoomVideoCodec(participants);
				const codecChanged = codecState.roomCodec !== selected;
				codecState.roomCodec = selected;
				await ctx.storage.put(SFU_KEY, codecState);
				if (codecChanged) {
					for (const socket of voiceSockets(ctx))
						send(socket.ws, { type: 'voice-codec', codec: selected ?? null });
				} else send(ws, { type: 'voice-codec', codec: selected ?? null });
				if (!sfu) {
					// No call here, but room chat still works, and so does what the Storyteller held.
					send(ws, { type: 'voice-unavailable', reason: 'not-set-up' });
				} else send(ws, { type: 'voice-ice', iceServers: await iceServers(host.env) });
				tellViews(ctx, voice, room);
				tellModeration(await loadModeration(ctx), rosterOf(room), [{ ws, speaker }]);
				await tellTranscribing(ctx, host.env, [{ ws, speaker }], namesOf(room));
				tellMirrors(ctx, await loadSfu(ctx), ws);
				return;
			}
			if (message.type === 'voice-codec-overloaded') {
				const codecState = await loadSfu(ctx);
				const current = codecState.codecCapabilities?.[speaker];
				// Only accept a report about the codec currently selected for this room and this
				// publisher. A stale sample must not remove a codec from a newer negotiation.
				if (codecState.roomCodec === message.codec && current?.send.includes(message.codec)) {
					codecState.codecCapabilities = {
						...codecState.codecCapabilities,
						[speaker]: {
							...current,
							send: current.send.filter((codec) => codec !== message.codec)
						}
					};
					await ctx.storage.put(SFU_KEY, codecState);
					await refreshRoomCodec(ctx);
				}
				return;
			}
			if (message.type === 'voice-on') {
				const next = switchCall(voice, message.on, message.kind);
				// No voice or video left: transcription's streams stop with the call.
				if (sfu && hasMedia(voice) && !hasMedia(next)) await streamsFor(host, sfu, room, true);
				if (next) await ctx.storage.put(VOICE_KEY, next);
				else if (voice) {
					const cleanupPending = sfu ? await retireAll(host, sfu) : false;
					await ctx.storage.delete([
						VOICE_KEY,
						...(cleanupPending ? [] : [SFU_KEY]),
						MOVES_KEY,
						LEVEL_KEY,
						MODERATION_KEY
					]);
				}
				// Only chat left on: stop every publisher and subscription before forgetting sessions.
				if (next && !hasMedia(next) && sfu) {
					const cleanupPending = await retireAll(host, sfu);
					if (!cleanupPending) await ctx.storage.delete(SFU_KEY);
				}
				tellViews(ctx, next, room);
				tellModeration(await loadModeration(ctx), rosterOf(room), voiceSockets(ctx));
				// Voice or video turned off stops reaching anyone at once; on again, it comes back.
				if (next && hasMedia(next) && voice && sfu) await syncAll(host, sfu, room);
				return;
			}
			if (!sfu) return send(ws, { type: 'voice-unavailable', reason: 'not-set-up' });
			if (!hasMedia(voice)) return send(ws, { type: 'voice-unavailable', reason: 'off' });
			if (message.type === 'voice-join') {
				// Taken out of the call by the Storyteller: no joining until let back.
				if (isRemoved(await loadModeration(ctx), speaker)) {
					return send(ws, { type: 'voice-error', reason: 'voice-join' });
				}
				// A game with no voice or cameras at any time has no call (its chat still works).
				if (!hasCall(communicationOf(voice)))
					return send(ws, { type: 'voice-unavailable', reason: 'off' });
				const budget = await voiceBudget(host.env);
				if (budget.level === 'stop')
					return send(ws, { type: 'voice-unavailable', reason: 'budget' });
				// Seats and the Storyteller always get in; spectators have a limit of their own.
				const roster = rosterOf(room);
				const watching = (who: string) =>
					who !== STORYTELLER && !roster.find((m) => m.memberId === who)?.seated;
				if (watching(speaker)) {
					const watchers = Object.keys((await loadSfu(ctx)).pubs).filter(
						(s) => s !== speaker && watching(s)
					);
					if (!hasRoomToWatch(watchers.length, budget.limits))
						return send(ws, { type: 'voice-unavailable', reason: 'full' });
				}
				await drop(host, sfu, room, speaker);
				const sessionId = await sfu.newSession();
				const tracks = message.tracks ?? [];
				const answer = message.sdp
					? await sfu.publish(
							sessionId,
							message.sdp,
							tracks.map((t) => ({ mid: t.mid, trackName: t.name }))
						)
					: undefined;
				const state = await loadSfu(ctx);
				state.pubs[speaker] = {
					sessionId,
					tracks: tracks.map(({ mid, name, kind }) => ({ mid, name, kind }))
				};
				state.pulls[speaker] = [];
				if (message.mirrored) state.mirrored = { ...state.mirrored, [speaker]: true };
				await ctx.storage.put(SFU_KEY, state);
				send(ws, answer ? { type: 'voice-joined', sdp: answer } : { type: 'voice-joined' });
				if (message.mirrored) tellMirrors(ctx, state);
				// Someone joining after cameras went off is told too.
				if (budget.level === 'audio-only' || budget.level === 'unknown')
					send(ws, { type: 'voice-cameras-off' });
				await syncAll(host, sfu, room);
				return;
			}
			if (message.type === 'voice-connected') {
				const state = await loadSfu(ctx);
				const pub = state.pubs[speaker];
				if (!pub || pub.connected) return;
				pub.connected = true;
				await ctx.storage.put(SFU_KEY, state);
				await syncAll(host, sfu, room);
				return;
			}
			if (message.type === 'voice-camera' || message.type === 'voice-mic') {
				const state = await loadSfu(ctx);
				const pub = state.pubs[speaker];
				if (!pub || !switchTrack(pub, message.type, message.on)) return;
				await ctx.storage.put(SFU_KEY, state);
				await syncAll(host, sfu, room);
				return;
			}
			if (message.type === 'voice-spotlight') {
				const state = await loadSfu(ctx);
				const spotlight = { ...state.spotlight };
				if (message.speaker) spotlight[speaker] = message.speaker;
				else delete spotlight[speaker];
				state.spotlight = spotlight;
				await ctx.storage.put(SFU_KEY, state);
				await syncAll(host, sfu, room);
				return;
			}
			if (message.type === 'voice-unseen') {
				const state = await loadSfu(ctx);
				if (!state.pubs[speaker]) return;
				const unseen = { ...state.unseen };
				if (message.all) unseen[speaker] = { all: true };
				else if (message.speakers?.length) unseen[speaker] = { speakers: message.speakers };
				else delete unseen[speaker];
				state.unseen = unseen;
				await ctx.storage.put(SFU_KEY, state);
				await syncAll(host, sfu, room);
				return;
			}
			if (message.type === 'voice-mirror') {
				const state = await loadSfu(ctx);
				// Only someone in the call: their mirror goes when their session does (drop).
				if (!state.pubs[speaker]) return;
				const mirrored = { ...state.mirrored };
				if (message.mirrored) mirrored[speaker] = true;
				else delete mirrored[speaker];
				state.mirrored = mirrored;
				await ctx.storage.put(SFU_KEY, state);
				tellMirrors(ctx, state);
				return;
			}
			if (message.type === 'voice-history') {
				send(ws, {
					type: 'voice-history',
					moves: (await ctx.storage.get<VoiceMove[]>(MOVES_KEY)) ?? []
				});
				return;
			}
			if (message.type === 'voice-answer') {
				const state = await loadSfu(ctx);
				const offered = state.pending[speaker];
				const pub = state.pubs[speaker];
				if (!offered || !pub) return;
				await sfu.renegotiate(pub.sessionId, message.sdp);
				state.pulls[speaker] = [...(state.pulls[speaker] ?? []), ...offered];
				delete state.pending[speaker];
				const again = state.dirty[speaker];
				delete state.dirty[speaker];
				await ctx.storage.put(SFU_KEY, state);
				if (again) await syncAll(host, sfu, room);
				return;
			}
			if (message.type === 'voice-leave') {
				await drop(host, sfu, room, speaker, true);
				return;
			}
			const next = changed(voice, rosterOf(room), speaker, message);
			if (!next || next === voice) return;
			await ctx.storage.put(VOICE_KEY, next);
			tellViews(ctx, next, room);
			const by = speaker === STORYTELLER ? 'storyteller' : 'self';
			const moves = movesBetween(voice, next, Date.now(), by);
			if (moves.length) {
				const history = withMoves((await ctx.storage.get<VoiceMove[]>(MOVES_KEY)) ?? [], moves);
				await ctx.storage.put(MOVES_KEY, history);
				toSpeaker(ctx, STORYTELLER, { type: 'voice-history', moves: history });
			}
			await syncAll(host, sfu, room);
		} catch (error) {
			console.error('voice', message.type, String(error));
			send(ws, { type: 'voice-error', reason: message.type });
		}
	}
}

/** The roster each room's call last followed; forgotten when the room sleeps, which is fine. */
const followed = new WeakMap<DurableObjectState, string>();

/** The room was saved: when who hears whom may have changed, the call follows (in the background). */
export function followVoiceRoster(host: VoiceHost, room: RoomState): void {
	const roster = voiceRosterKey(room);
	if (followed.get(host.ctx) === roster) return;
	followed.set(host.ctx, roster);
	host.ctx.waitUntil(
		voiceRosterChanged(host, room).catch((error: unknown) =>
			console.error('voice roster', String(error))
		)
	);
}

/**
 * Someone joined, left, took a seat or was renamed: names follow at once (the Storyteller chat
 * shows them with the call off), and the call follows while it is on.
 */
function voiceRosterChanged(host: VoiceHost, room: RoomState): Promise<void> {
	return serial(host.ctx, async () => {
		const voice = await host.ctx.storage.get<VoiceState>(VOICE_KEY);
		tellViews(host.ctx, voice, room);
		const sfu = sfuOf(host.env);
		if (voice && hasMedia(voice) && sfu) await syncAll(host, sfu, room);
	});
}

/** A socket closed: when it was a speaker's last voice socket, everyone stops receiving it. */
export function voiceSocketGone(
	host: VoiceHost,
	ws: WebSocket,
	room: RoomState | undefined
): Promise<void> {
	const who = ws.deserializeAttachment() as Attachment | null;
	if (!room || !who || (who.role !== 'host' && who.role !== 'player') || !who.voice)
		return Promise.resolve();
	const speaker = speakerOf(who);
	return serial(host.ctx, async () => {
		const still = voiceSockets(host.ctx).some(
			(s) => s.speaker === speaker && s.ws !== ws && s.ws.readyState === WebSocket.OPEN
		);
		if (!still) await drop(host, sfuOf(host.env), room, speaker, true);
	});
}
