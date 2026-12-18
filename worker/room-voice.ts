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
	setMovementLocked,
	STORYTELLER,
	newVoiceState,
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
	noChanges,
	pullChanges,
	wantedTracks,
	type Publication,
	type Pull
} from '../src/lib/core/sync/room-voice-pulls.ts';
import {
	parseVoiceMessage,
	storytellerOnly,
	type VoiceClientMessage,
	type VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { canChat, canSpectatorChat, messageable } from '../src/lib/core/sync/room-chat.ts';
import { relayChat } from './room-chat.ts';
import { iceServers, sfuOf, SfuError, type RealtimeEnv, type Sfu } from './realtime-sfu.ts';
import { voiceBudget } from './voice-budget.ts';
import { hasRoomToWatch, type BudgetLevel } from '../src/lib/core/sync/voice-limits.ts';
import { sendText, type Attachment } from './room-sockets.ts';
import {
	deliverLine,
	reconcileStreams,
	tellTranscribing,
	transcribeMessage,
	transcriptReaders,
	type TranscribeRoomEnv
} from './room-transcribe.ts';
import type { TranscriptLine } from '../src/lib/core/transcribe/transcriber.ts';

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
	/** The one face each device shows big, by speaker id. */
	spotlight?: Record<string, string>;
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

function rosterOf(room: RoomState): VoiceMember[] {
	const order = new Map(room.public?.seats.map((seat, i) => [seat.seatId, i]) ?? []);
	return room.members.map((m) => {
		const seat = m.seatId === undefined ? undefined : order.get(m.seatId);
		return {
			memberId: m.memberId,
			seated: m.seatId !== undefined,
			...(seat !== undefined && { seat })
		};
	});
}

function namesOf(room: RoomState): Record<string, string> {
	const names: Record<string, string> = { [STORYTELLER]: 'Storyteller' };
	for (const member of room.members) if (member.name) names[member.memberId] = member.name;
	return names;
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

/** Tells every voice socket what it may know of the voice room. */
function tellViews(ctx: DurableObjectState, voice: VoiceState | undefined, room: RoomState): void {
	const roster = rosterOf(room);
	const names = namesOf(room);
	for (const { ws, speaker } of voiceSockets(ctx)) {
		if (!voice) {
			send(ws, { type: 'voice-view', on: false, names, me: speaker });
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
			me: speaker,
			...(canChat(voice, roster, speaker) && { chat: true as const }),
			...(canSpectatorChat(voice, roster, speaker) && { spectatorChat: true as const }),
			...(privateTo.length > 0 && { privateTo })
		});
	}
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
	level: BudgetLevel
): Promise<void> {
	const pub = state.pubs[speaker];
	if (!pub) return;
	if (state.pending[speaker]) {
		state.dirty[speaker] = true;
		return;
	}
	const have = state.pulls[speaker] ?? [];
	// Its `voice-connected` brings it back here once its connection is up.
	if (!canReceive(pub, have)) return;
	const changes = pullChanges(
		have,
		affordable(
			wantedTracks(voice, roster, state.pubs, speaker, state.spotlight?.[speaker]),
			state,
			level
		)
	);
	if (noChanges(changes)) return;
	if (changes.close.length) {
		const mids = changes.close.map((pull) => pull.mid);
		await sfu.close(pub.sessionId, mids);
		state.pulls[speaker] = have.filter((pull) => !mids.includes(pull.mid));
		toSpeaker(ctx, speaker, { type: 'voice-closed', mids });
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
	if (level === 'ok') return;
	const message: VoiceServerMessage =
		level === 'stop'
			? { type: 'voice-unavailable', reason: 'budget' }
			: { type: 'voice-cameras-off' };
	for (const speaker of Object.keys(state.pubs)) toSpeaker(ctx, speaker, message);
}

const LEVEL_KEY = 'voice-level';

async function syncAll(host: VoiceHost, sfu: Sfu, room: RoomState): Promise<void> {
	const voice = await host.ctx.storage.get<VoiceState>(VOICE_KEY);
	const state = await loadSfu(host.ctx);
	if (voice) {
		const roster = rosterOf(room);
		const { level } = await voiceBudget(host.env);
		// Said once per change, not on every sync.
		if ((await host.ctx.storage.get<BudgetLevel>(LEVEL_KEY)) !== level) {
			await host.ctx.storage.put(LEVEL_KEY, level);
			tellLevel(host.ctx, state, level);
		}
		for (const speaker of Object.keys(state.pubs)) {
			try {
				await syncOne(host.ctx, sfu, state, voice, roster, speaker, level);
			} catch (error) {
				// 425: the SFU isn't ready for that session yet; its `voice-connected` retries.
				if (!(error instanceof SfuError && error.status === 425))
					console.error('voice sync', speaker, String(error));
			}
		}
	}
	await host.ctx.storage.put(SFU_KEY, state);
	host.ctx.waitUntil(streamsFor(host, sfu, room));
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
					await tellTranscribing(host.ctx, host.env, voiceSockets(host.ctx));
			} catch (error) {
				console.error('transcribe sync', String(error));
			}
		},
		streamQueues
	);
}

/** What the room's Transcriber asks the Room: who hears a speaker now, or a finished line. */
export type TranscriptAsk = { speaker: string } | { line: TranscriptLine; atStart: string[] };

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
	const readers = await transcriptReaders(ctx, voice, rosterOf(room), inCall, speaker);
	if ('line' in ask) await deliverLine(voiceSockets(ctx), ask.line, ask.atStart, readers);
	return readers;
}

/** Forgets a speaker's session: everyone stops receiving its tracks. */
async function drop(
	host: VoiceHost,
	sfu: Sfu | undefined,
	room: RoomState,
	speaker: string
): Promise<void> {
	const state = await loadSfu(host.ctx);
	if (!state.pubs[speaker]) return;
	delete state.pubs[speaker];
	delete state.pulls[speaker];
	delete state.pending[speaker];
	delete state.dirty[speaker];
	delete state.spotlight?.[speaker];
	const wasMirrored = state.mirrored?.[speaker];
	delete state.mirrored?.[speaker];
	await host.ctx.storage.put(SFU_KEY, state);
	if (wasMirrored) tellMirrors(host.ctx, state);
	if (sfu) await syncAll(host, sfu, room);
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
		case 'voice-communication':
			return { ...voice, communication: message.rules };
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
	const message = parseVoiceMessage(raw);
	const speaker = speakerOf(who);
	if (!message || (storytellerOnly(message) && speaker !== STORYTELLER)) return Promise.resolve();
	// Room chat needs no SFU and doesn't wait behind its calls.
	if (
		message.type === 'voice-chat' ||
		message.type === 'voice-chat-edit' ||
		message.type === 'voice-chat-react'
	) {
		return host.ctx.storage
			.get<VoiceState>(VOICE_KEY)
			.then((voice) =>
				relayChat(host.ctx, voice, rosterOf(room), voiceSockets(host.ctx), ws, speaker, message)
			);
	}
	if (message.type === 'voice-transcribe' || message.type === 'voice-transcribe-me') {
		return transcribeStep(host, speaker, message, room);
	}
	return serial(host.ctx, () => voiceStep(host, ws, who, message, speaker, room));
}

/** Transcription's switches: saved at once, streams changed on their own queue. */
async function transcribeStep(
	host: VoiceHost,
	speaker: string,
	message: Extract<VoiceClientMessage, { type: 'voice-transcribe' | 'voice-transcribe-me' }>,
	room: RoomState
): Promise<void> {
	const sfu = sfuOf(host.env);
	if (!sfu || !(await host.ctx.storage.get<VoiceState>(VOICE_KEY))) return;
	if (!(await transcribeMessage(host.ctx, host.env, speaker, message))) return;
	await tellTranscribing(host.ctx, host.env, voiceSockets(host.ctx));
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
				if (!sfu) {
					// No call here, but room chat still works.
					send(ws, { type: 'voice-unavailable', reason: 'not-set-up' });
					return tellViews(ctx, voice, room);
				}
				send(ws, { type: 'voice-ice', iceServers: await iceServers(host.env) });
				tellViews(ctx, voice, room);
				await tellTranscribing(ctx, host.env, [{ ws, speaker }]);
				tellMirrors(ctx, await loadSfu(ctx), ws);
				return;
			}
			if (message.type === 'voice-on') {
				if (message.on && !voice) await ctx.storage.put(VOICE_KEY, newVoiceState());
				if (!message.on && voice) {
					if (sfu) await streamsFor(host, sfu, room, true);
					await ctx.storage.delete([VOICE_KEY, SFU_KEY, MOVES_KEY, LEVEL_KEY]);
				}
				tellViews(ctx, await ctx.storage.get<VoiceState>(VOICE_KEY), room);
				return;
			}
			if (!sfu) return send(ws, { type: 'voice-unavailable', reason: 'not-set-up' });
			if (!voice) return send(ws, { type: 'voice-unavailable', reason: 'off' });
			if (message.type === 'voice-join') {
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
					tracks: tracks.map(({ name, kind }) => ({ name, kind }))
				};
				state.pulls[speaker] = [];
				if (message.mirrored) state.mirrored = { ...state.mirrored, [speaker]: true };
				await ctx.storage.put(SFU_KEY, state);
				send(ws, answer ? { type: 'voice-joined', sdp: answer } : { type: 'voice-joined' });
				if (message.mirrored) tellMirrors(ctx, state);
				// Someone joining after cameras went off is told too.
				if (budget.level === 'audio-only') send(ws, { type: 'voice-cameras-off' });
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
				await drop(host, sfu, room, speaker);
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
		if (!still) await drop(host, sfuOf(host.env), room, speaker);
	});
}
