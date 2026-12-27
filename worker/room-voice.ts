/**
 * A room's voice and video call (spike for online play, see room-voice.ts). The room decides
 * who receives whose tracks and asks Cloudflare's Realtime SFU for them on each device's
 * session; a device only answers the offers it is sent, so it can't choose to listen in.
 * Everything runs one step at a time per room: each SFU session must finish one offer and
 * answer before the next change (developers.cloudflare.com/realtime/sfu/api/).
 */
import {
	chatOn,
	communicationOf,
	hasCall,
	hasMedia,
	STORYTELLER,
	callOnDiscord,
	switchCall,
	cantSend,
	voiceView,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';
import { canReact } from '../src/lib/core/sync/room-reactions.ts';
import { movesBetween, withMoves, type VoiceMove } from '../src/lib/core/sync/room-voice-moves.ts';
import { CAMERA, SPARE, type Publication } from '../src/lib/core/sync/room-voice-pulls.ts';
import {
	parseVoiceMessage,
	storytellerOnly,
	type VoiceClientMessage,
	type VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import { parseTalkMessage, withTalksView } from '../src/lib/core/sync/room-voice-talks.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { keepsPrivateChat } from '../src/lib/core/sync/slow-chat.ts';
import { namesOf, rosterOf, shownOf, voiceRosterKey } from './room-voice-roster.ts';
import { canChat, canSpectatorChat, messageable } from '../src/lib/core/sync/room-chat.ts';
import { isRemoved, parseModerationMessage } from '../src/lib/core/sync/room-voice-moderation.ts';
import {
	forgetModeration,
	loadModeration,
	moderationIn,
	moderationMessage,
	screenStarted,
	tellModeration
} from './room-voice-moderation.ts';
import { settledTalks, talkMessage } from './room-voice-talks.ts';
import { forgetChat, settleChat, type ChatHost } from './room-kept-chat.ts';
import { chatMessage, isChatMessage, sendKeptChat } from './room-voice-chat.ts';
import { callHostId, callReady, callSfu, programAsked, tellCallHost } from './call-host.ts';
import { changed } from './room-voice-changes.ts';
import { syncLocks } from './room-voice-locks.ts';
import { isScreenMessage, screenChange, screenView } from './room-screens.ts';
import { settleScreen, stopScreen } from '../src/lib/core/sync/room-screens.ts';
import { sfuOf, SfuError, type RealtimeEnv, type Sfu } from './realtime-sfu.ts';
import {
	facesShownBig,
	levelFor,
	largeStarted,
	nextRetry,
	noteUnseen,
	syncLarge,
	syncOne,
	syncStarted,
	type SfuState
} from './room-voice-sync.ts';
import {
	followStream,
	loadPages,
	pageListeners,
	syncStreamPages,
	tellPages,
	welcomeToStream,
	type StreamEnv
} from './room-stream.ts';
import { serial } from './room-voice-queue.ts';
import { isSuspended, type AccountEnv } from './account/objects.ts';
import type { FriendsEnv } from './friends/routes.ts';
import type { PushEnv } from './push.ts';
import { socketAccount } from './room-accounts.ts';
import { proPayer } from './room-pro.ts';
import { hasRoomToWatch, type BudgetLevel } from '../src/lib/core/sync/voice-limits.ts';
import type { Attachment } from './room-sockets.ts';
import {
	send,
	speakerOf,
	tellMirrors,
	tellSlow,
	toSpeaker,
	voiceSockets,
	type Speaking
} from './room-voice-sockets.ts';
import {
	isListenSwitch,
	reconcileStreams,
	tellTranscribing,
	transcribeMessage,
	type ListenSwitch,
	type TranscribeRoomEnv
} from './room-transcribe.ts';
import { checkedChoice, followRecordGame, recordReaders } from './room-record.ts';
import { recordTakenDown as recordStopped, type TakenDown } from './room-record.ts';
import { voiceBudget } from './voice-budget.ts';
/** A recording still going ends with its room (room.ts forget), opening its owner's download. */
export { recordGone } from './room-record.ts';

const VOICE_KEY = 'voice';
const SFU_KEY = 'voice-sfu';
const MOVES_KEY = 'voice-moves';

export type VoiceEnv = RealtimeEnv &
	TranscribeRoomEnv &
	AccountEnv &
	StreamEnv &
	PushEnv &
	Pick<FriendsEnv, 'FRIEND_BOOKS' | 'DATA'>;
export interface VoiceHost extends ChatHost {
	env: VoiceEnv;
	/** Chat was turned off: what the room itself keeps of it goes too (slow-chat.ts). */
	chatOff?(): Promise<void>;
}

/**
 * Recording's streams get a queue of their own: a track request to the SFU can take seconds
 * while phones connect, and switching recording on shouldn't wait behind it.
 */
const streamQueues = new WeakMap<DurableObjectState, Promise<void>>();

export const loadVoice = (ctx: DurableObjectState) => ctx.storage.get<VoiceState>(VOICE_KEY);

/** The connections on what carries the call now: those on what carried it before are over. */
export async function loadSfu(ctx: DurableObjectState): Promise<SfuState> {
	const onHost = callHostId(ctx);
	const kept = await ctx.storage.get<SfuState>(SFU_KEY);
	if (kept && kept.onHost === onHost) return kept;
	return { pubs: {}, pulls: {}, pending: {}, dirty: {}, ...(onHost && { onHost }) };
}

/** HD faces: with Pro, or on the Storyteller's own computer, where they cost us nothing. */
const sendsHd = async (ctx: DurableObjectState) =>
	callHostId(ctx) !== undefined || (await proPayer(ctx)) !== undefined;

/** Tells every voice socket what it may know of the voice room. */
async function tellViews(
	ctx: DurableObjectState,
	voice: VoiceState | undefined,
	room: RoomState
): Promise<void> {
	const onHost = callHostId(ctx) !== undefined;
	const pro = await sendsHd(ctx);
	const mod = voice?.screens ? await loadModeration(ctx) : undefined;
	const roster = rosterOf(room);
	const shown = shownOf(room);
	const keeps = keepsPrivateChat(room);
	await tellPages(ctx, room, voice);
	for (const { ws, speaker } of voiceSockets(ctx)) {
		if (!voice) {
			send(ws, { type: 'voice-view', on: false, ...shown, you: speaker });
			continue;
		}
		const view = withTalksView(voiceView(voice, roster, speaker), voice, roster, speaker);
		// In a slow game, people who are away get it when they come back.
		const away = keeps ? room.members.map((m) => m.memberId) : [];
		const everyone = [...new Set([...voiceSockets(ctx).map((s) => s.speaker), ...away])];
		const privateTo = messageable(voice, roster, speaker, everyone);
		const unsent = cantSend(voice, roster, speaker);
		send(ws, {
			type: 'voice-view',
			on: true,
			view,
			...shown,
			you: speaker,
			...(canChat(voice, roster, speaker) && { chat: true as const }),
			...(canReact(voice, roster, speaker) && { react: true as const }),
			...screenView(voice, roster, mod, speaker),
			...(voice.noVoice && { noVoice: true as const }),
			...(voice.noVideo && { noVideo: true as const }),
			...(voice.noChat && { noChat: true as const }),
			...(voice.discord && { discord: voice.discord }),
			...(unsent.length > 0 && { cantSend: unsent }),
			...(pro && { pro: true as const }),
			...(onHost && { onHost: true as const }),
			...(canSpectatorChat(voice, roster, speaker) && { spectatorChat: true as const }),
			...(privateTo.length > 0 && { privateTo }),
			...(keeps && { keepsChat: true as const })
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

/** What a device in the call is told of the data limit: it opens or lets go of its camera. */
const LEVEL_MESSAGE: Record<BudgetLevel, VoiceServerMessage> = {
	ok: { type: 'voice-cameras-on' },
	'audio-only': { type: 'voice-cameras-off' },
	stop: { type: 'voice-unavailable', reason: 'budget' }
};

const LEVEL_KEY = 'voice-level';

async function syncAll(host: VoiceHost, sfu: Sfu, room: RoomState): Promise<void> {
	const voice = await loadVoice(host.ctx);
	const state = await loadSfu(host.ctx);
	const mod = await moderationIn(host.ctx, room);
	let pagesRetry: number | undefined;
	if (voice) {
		const roster = rosterOf(room);
		const { level } = await voiceBudget(host.env);
		// Said once per change, not on every sync.
		if (((await host.ctx.storage.get<BudgetLevel>(LEVEL_KEY)) ?? 'ok') !== level) {
			await host.ctx.storage.put(LEVEL_KEY, level);
			for (const speaker of Object.keys(state.pubs))
				toSpeaker(host.ctx, speaker, LEVEL_MESSAGE[levelFor(state, speaker, level)]);
		}
		// Before anyone is sent more: what they get can be opened as it comes.
		const pages = state.onHost ? await pageListeners(host.ctx, room, { voice, roster }) : [];
		const tell = (to: string, message: VoiceServerMessage) => toSpeaker(host.ctx, to, message);
		syncLocks(state, { voice, roster, mod }, tell, pages);
		await Promise.all(
			Object.entries(state.pubs).map(([speaker, pub]) =>
				syncStarted(sfu, pub).catch((error: unknown) =>
					console.error('voice start', speaker, String(error))
				)
			)
		);
		// Every phone's session at once: the SFU lets different sessions change side by side, and
		// adding tracks to one can take seconds (measured Dec 17: 8 s each), so one after another
		// held up every phone, and every message the room had queued, for the sum of them.
		await Promise.all(
			Object.keys(state.pubs).map(async (speaker) => {
				try {
					await syncOne(sfu, state, { voice, roster, speaker, mod, level }, (message) =>
						toSpeaker(host.ctx, speaker, message)
					);
				} catch (error) {
					// 425: the SFU isn't ready for that session yet; its `voice-connected` retries.
					if (!(error instanceof SfuError && error.status === 425))
						console.error('voice sync', speaker, String(error));
				}
			})
		);
		const big = facesShownBig(state, { voice, roster, mod, level });
		const pro = await sendsHd(host.ctx);
		syncLarge(state, big, pro, (speaker, message) => toSpeaker(host.ctx, speaker, message));
		pagesRetry = await syncStreamPages(host.ctx, sfu, state, { voice, roster, mod, level }, room);
	}
	await host.ctx.storage.put(SFU_KEY, state);
	await tellCallHost(host.ctx, room, state.pubs, (await loadPages(host.ctx)).pubs);
	host.ctx.waitUntil(streamsFor(host, sfu, room));
	const retry = Math.min(nextRetry(state, Date.now()) ?? Infinity, pagesRetry ?? Infinity);
	retryLater(host, room, Number.isFinite(retry) ? retry : undefined);
}

/** The room each call's last sync saw, so a timed retry follows later joins and moves. */
const lastRoom = new WeakMap<DurableObjectState, RoomState>();
/** Each call's next timed sync, and when it runs. */
const retries = new WeakMap<DurableObjectState, { at: number; timer: number }>();

/** Syncs again at `at`, for what the SFU refused or didn't stop (`nextRetry`), or sooner if one will. */
function retryLater(host: VoiceHost, room: RoomState, at: number | undefined): void {
	lastRoom.set(host.ctx, room);
	const planned = retries.get(host.ctx);
	if (at === undefined || (planned && planned.at <= at)) return;
	if (planned) clearTimeout(planned.timer);
	const timer = setTimeout(
		() => {
			retries.delete(host.ctx);
			void serial(host.ctx, async () => {
				const voice = await loadVoice(host.ctx);
				const latest = lastRoom.get(host.ctx);
				// Asked again now: the call may have moved since this was planned.
				const sfu = callSfu(host);
				if (sfu && voice && hasMedia(voice) && latest) await syncAll(host, sfu, latest);
			}).catch((error: unknown) => console.error('voice retry', String(error)));
		},
		Math.max(0, at - Date.now()) + 100
	);
	retries.set(host.ctx, { at, timer });
}

/**
 * Starts and stops recording's streams to match the call as it is when the step runs
 * (room-transcribe.ts), on the streams' own queue. `off`: the call is ending, stop them all.
 * A call on the Storyteller's own computer has none: they come from our call service.
 */
function streamsFor(host: VoiceHost, sfu: Sfu, room: RoomState, off = false): Promise<void> {
	return serial(
		host.ctx,
		async () => {
			if (!off && callHostId(host.ctx)) return;
			try {
				const voice = off ? undefined : await loadVoice(host.ctx);
				const { pubs } = await loadSfu(host.ctx);
				if (await reconcileStreams(host.ctx, host.env, sfu, voice, rosterOf(room), pubs))
					await tellTranscribing(host.ctx, host.env, voiceSockets(host.ctx), namesOf(room));
			} catch (error) {
				console.error('record sync', String(error));
			}
		},
		streamQueues
	);
}

/** Tells the room's Transcriber (through the Room's `listeners`) who hears a speaker now. */
export async function recordedListeners(
	ctx: DurableObjectState,
	room: RoomState | undefined,
	speaker: string
): Promise<string[]> {
	if (!room) return [];
	const voice = await loadVoice(ctx);
	const inCall = Object.keys((await loadSfu(ctx)).pubs);
	return recordReaders(ctx, voice, rosterOf(room), inCall, speaker);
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
	const wasSlow = state.pubs[speaker].slow;
	delete state.pubs[speaker];
	delete state.pulls[speaker];
	delete state.pending[speaker];
	delete state.dirty[speaker];
	delete state.unclosed?.[speaker];
	delete state.spotlight?.[speaker];
	delete state.unseen?.[speaker];
	const wasMirrored = state.mirrored?.[speaker];
	delete state.mirrored?.[speaker];
	await host.ctx.storage.put(SFU_KEY, state);
	if (wasMirrored) tellMirrors(host.ctx, state);
	if (wasSlow) tellSlow(host.ctx, state);
	const voice = await host.ctx.storage.get<VoiceState>(VOICE_KEY);
	if (voice?.screen === speaker) {
		const next = stopScreen(voice, speaker);
		await host.ctx.storage.put(VOICE_KEY, next);
		await tellViews(host.ctx, next, room);
	}
	if (sfu) await syncAll(host, sfu, room);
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
			const sfu = callSfu(host);
			await moderationMessage(host.ctx, room, voiceSockets(host.ctx), speaker, moderation, {
				drop: (member) => drop(host, sfu, room, member),
				resync: async () => {
					const voice = await loadVoice(host.ctx);
					if (voice?.talks || voice?.screens)
						await tellViews(host.ctx, await settledTalks(host.ctx, rosterOf(room), voice), room);
					if (sfu) await syncAll(host, sfu, room);
				}
			});
		});
	}
	const talk = parseTalkMessage(raw);
	if (talk) {
		return serial(host.ctx, async () => {
			const next = await talkMessage(host.ctx, rosterOf(room), speaker, talk);
			if (!next) return;
			await tellViews(host.ctx, next, room);
			const sfu = callSfu(host);
			if (sfu && hasMedia(next)) await syncAll(host, sfu, room);
		});
	}
	const message = parseVoiceMessage(raw);
	if (!message || (storytellerOnly(message) && speaker !== STORYTELLER)) return Promise.resolve();
	// Room chat needs no SFU and doesn't wait behind its calls.
	if (isChatMessage(message))
		return chatMessage(host, ws, room, voiceSockets(host.ctx), speaker, message);
	if (isListenSwitch(message)) {
		const step = (m: ListenSwitch) =>
			transcribeStep(host, room, () => transcribeMessage(host.ctx, host.env, speaker, m));
		if (message.type !== 'voice-record-me') return step(message);
		return checkedChoice(host.ctx, host.env, ws, message).then(step);
	}
	if (message.type === 'voice-program')
		return programAsked(host.ctx, message, () => host.ctx.waitUntil(callMoved(host, room)));
	// In at once, so chat reaches this device while its call waits its turn behind the SFU's calls.
	if (message.type === 'voice-ready') {
		const now = (ws.deserializeAttachment() as Speaking | null) ?? who;
		ws.serializeAttachment({ ...now, voice: true } satisfies Attachment);
	}
	return serial(host.ctx, () => voiceStep(host, ws, speaker, message, room));
}

/** The call goes from `voice` to `to`: its voice, video or chat turned on or off. */
async function switchedCall(
	host: VoiceHost,
	voice: VoiceState | undefined,
	to: VoiceState | undefined,
	room: RoomState
): Promise<void> {
	const { ctx } = host;
	const next = to && settleScreen(to, rosterOf(room));
	const sfu = callSfu(host);
	// No voice or video left: recording's streams stop with the call.
	if (sfu && hasMedia(voice) && !hasMedia(next)) await streamsFor(host, sfu, room, true);
	if (next) await ctx.storage.put(VOICE_KEY, next);
	else if (voice) {
		await ctx.storage.delete([VOICE_KEY, SFU_KEY, MOVES_KEY, LEVEL_KEY]);
		await forgetModeration(ctx);
	}
	if (!chatOn(next)) {
		forgetChat(host);
		await host.chatOff?.();
	}
	// Only chat left on: phones close their connections, and the room forgets them.
	if (next && !hasMedia(next)) await ctx.storage.delete(SFU_KEY);
	if (voice && !hasMedia(next)) tellSlow(ctx, { pubs: {} });
	await tellViews(ctx, next, room);
	await tellModeration(ctx, room, voiceSockets(ctx));
	// Voice or video turned off stops reaching anyone at once; on again, it comes back.
	if (next && hasMedia(next) && voice && sfu) await syncAll(host, sfu, room);
}

/** Sets the call to `next` where the room decides it, not its Storyteller (room-waiting.ts). */
export function setVoice(host: VoiceHost, room: RoomState, next: VoiceState): Promise<void> {
	return serial(host.ctx, async () => {
		const voice = await host.ctx.storage.get<VoiceState>(VOICE_KEY);
		if (voice && hasMedia(voice) === hasMedia(next)) return;
		await switchedCall(host, voice, next, room);
	});
}

/** A deleted account or a recording taken down is no longer recorded here (room-record.ts). */
export async function recordTakenDown(host: VoiceHost, room: RoomState, what: TakenDown) {
	if (await recordStopped(host.ctx, host.env, what)) await transcribeStep(host, room);
}

/** Captions' and recording's switches: saved at once, streams changed on their own queue. */
async function transcribeStep(
	host: VoiceHost,
	room: RoomState,
	change = () => Promise.resolve(true)
): Promise<void> {
	const sfu = callSfu(host);
	if (!sfu || !(await loadVoice(host.ctx))) return;
	if (!(await change())) return;
	await tellTranscribing(host.ctx, host.env, voiceSockets(host.ctx), namesOf(room));
	await streamsFor(host, sfu, room);
}

async function voiceStep(
	host: VoiceHost,
	ws: WebSocket,
	speaker: string,
	message: VoiceClientMessage,
	room: RoomState
): Promise<void> {
	{
		const sfu = callSfu(host);
		const { ctx } = host;
		const voice = await loadVoice(ctx);
		try {
			if (message.type === 'voice-ready') {
				send(ws, await callReady(host, room));
				const left = await welcomeToStream(host, ws, speaker, room);
				await tellViews(ctx, voice, room);
				await sendKeptChat(host, voice, room, { ws, speaker });
				await tellModeration(ctx, room, [{ ws, speaker }]);
				await tellTranscribing(ctx, host.env, [{ ws, speaker }], namesOf(room));
				const state = await loadSfu(ctx);
				tellMirrors(ctx, state, ws);
				tellSlow(ctx, state, ws);
				if (left && sfu) await syncAll(host, sfu, room);
				return;
			}
			if (message.type === 'voice-on' || message.type === 'voice-discord') {
				const next =
					message.type === 'voice-on'
						? switchCall(voice, message.on, message.kind)
						: callOnDiscord(voice, message.link);
				return await switchedCall(host, voice, next, room);
			}
			if (voice && isScreenMessage(message)) {
				const state = await loadSfu(ctx);
				const [roster, mod] = [rosterOf(room), await loadModeration(ctx)];
				const next = screenChange(voice, roster, mod, state.pubs, speaker, message);
				if (!next) return send(ws, { type: 'voice-error', reason: message.type });
				await ctx.storage.put({ [VOICE_KEY]: next, [SFU_KEY]: state });
				if (message.type === 'voice-screen' && message.on) await screenStarted(ctx, speaker);
				await tellViews(ctx, next, room);
				if (sfu && hasMedia(next)) await syncAll(host, sfu, room);
				return;
			}
			// Night, the Storyteller's talks and moves are the room's own to keep: they hold with no
			// call service, and while only chat is on (its night rule needs the night too).
			const change = voice && changed(voice, rosterOf(room), speaker, message);
			if (change) {
				if (change === voice) return;
				await ctx.storage.put(VOICE_KEY, change);
				const next = await settledTalks(ctx, rosterOf(room), change);
				await tellViews(ctx, next, room);
				const by = speaker === STORYTELLER ? 'storyteller' : 'self';
				const moves = movesBetween(voice, next, Date.now(), by);
				if (moves.length) {
					const history = withMoves((await ctx.storage.get<VoiceMove[]>(MOVES_KEY)) ?? [], moves);
					await ctx.storage.put(MOVES_KEY, history);
					toSpeaker(ctx, STORYTELLER, { type: 'voice-history', moves: history });
				}
				if (sfu && hasMedia(next)) await syncAll(host, sfu, room);
				return;
			}
			if (!sfu) return send(ws, { type: 'voice-unavailable', reason: 'not-set-up' });
			if (!hasMedia(voice)) return send(ws, { type: 'voice-unavailable', reason: 'off' });
			if (message.type === 'voice-join') {
				if (callHostId(ctx) && !message.locked)
					return send(ws, { type: 'voice-unavailable', reason: 'no-lock' });
				// Taken out of the call by the Storyteller: no joining until let back.
				if (isRemoved(await loadModeration(ctx), speaker)) {
					return send(ws, { type: 'voice-error', reason: 'voice-join' });
				}
				const account = socketAccount(ctx, ws);
				if (account && (await isSuspended(host.env, account)))
					return send(ws, { type: 'voice-unavailable', reason: 'suspended' });
				// A game with no voice or cameras at any time has no call (its chat still works).
				if (!hasCall(communicationOf(voice)))
					return send(ws, { type: 'voice-unavailable', reason: 'off' });
				const budget = await voiceBudget(host.env);
				const hidden = callHostId(ctx) !== undefined && message.hidden;
				const level = callHostId(ctx) && !hidden ? 'ok' : budget.level;
				if (level === 'stop') return send(ws, { type: 'voice-unavailable', reason: 'budget' });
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
				// Only the spare one is named now: the others as they start (syncStarted), so none is
				// forgotten for being turned off before the connection was up.
				const spare = tracks.filter((t) => t.name === SPARE);
				const named = spare.length ? spare : tracks;
				const answer = message.sdp
					? await sfu.publish(
							sessionId,
							message.sdp,
							named.map((t) => ({ mid: t.mid, trackName: t.name }))
						)
					: undefined;
				const state = await loadSfu(ctx);
				const off = (name: string) => !tracks.some((t) => t.name === name && !t.idle);
				state.pubs[speaker] = {
					sessionId,
					tracks: tracks
						.filter((t) => !spare.includes(t))
						.map((t) => (named.includes(t) ? t : { ...t, idle: true as const })),
					...(off('mic') && { micOff: true as const }),
					...(off(CAMERA.small) && { cameraOff: true as const }),
					...(hidden && { hidden })
				};
				state.pulls[speaker] = [];
				if (message.mirrored) state.mirrored = { ...state.mirrored, [speaker]: true };
				await ctx.storage.put(SFU_KEY, state);
				send(ws, answer ? { type: 'voice-joined', sdp: answer } : { type: 'voice-joined' });
				if (message.mirrored) tellMirrors(ctx, state);
				// Someone joining after cameras went off is told too, or back on while they were away.
				send(ws, LEVEL_MESSAGE[level]);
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
			if (message.type === 'voice-large') {
				const state = await loadSfu(ctx);
				const pub = state.pubs[speaker];
				if (!pub || !largeStarted(pub)) return;
				await ctx.storage.put(SFU_KEY, state);
				await syncAll(host, sfu, room);
				return;
			}
			if (message.type === 'voice-slow') {
				const state = await loadSfu(ctx);
				const pub = state.pubs[speaker];
				if (!pub || !pub.slow === !message.on) return;
				if (message.on) pub.slow = true;
				else delete pub.slow;
				await ctx.storage.put(SFU_KEY, state);
				tellSlow(ctx, state);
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
				noteUnseen(state, speaker, message);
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
		} catch (error) {
			console.error('voice', message.type, String(error));
			send(ws, { type: 'voice-error', reason: message.type });
		}
	}
}

/** Brings the call in line with the room now: who a page streams changed (room-stream.ts). */
export function syncCall(host: VoiceHost, room: RoomState): Promise<void> {
	return serial(host.ctx, async () => {
		const sfu = callSfu(host);
		if (sfu && hasMedia(await loadVoice(host.ctx))) await syncAll(host, sfu, room);
	});
}

/** An admin suspended the account on these sockets: they leave the call. */
export async function endCallOf(
	host: VoiceHost,
	room: RoomState,
	sockets: readonly WebSocket[]
): Promise<void> {
	await serial(host.ctx, async () => {
		for (const { ws, speaker } of voiceSockets(host.ctx)) {
			if (!sockets.includes(ws)) continue;
			await drop(host, callSfu(host), room, speaker);
			send(ws, { type: 'voice-unavailable', reason: 'suspended' });
		}
	});
}

/** The roster each room's call last followed; forgotten when the room sleeps, which is fine. */
const followed = new WeakMap<DurableObjectState, string>();

/** The room was saved: when who hears whom may have changed, the call follows (in the background). */
export function followVoiceRoster(host: VoiceHost, room: RoomState): void {
	const roster = voiceRosterKey(room);
	if (followed.get(host.ctx) === roster) return;
	followed.set(host.ctx, roster);
	settleChat(host, room);
	host.ctx.waitUntil(
		voiceRosterChanged(host, room).catch((error: unknown) =>
			console.error('voice roster', String(error))
		)
	);
}

/**
 * Someone joined, left, took a seat or was renamed: names follow at once (the Storyteller chat
 * shows them with the call off), and the call follows while it is on. So it does when a
 * nomination opens or closes, which can say who is heard, when the game gains or loses Pro, and
 * when a game starts or ends, which says what is recorded.
 */
export function voiceRosterChanged(host: VoiceHost, room: RoomState): Promise<void> {
	return serial(host.ctx, async () => {
		await followStream(host, room);
		const saved = await loadVoice(host.ctx);
		const voice = saved && (await settledTalks(host.ctx, rosterOf(room), saved));
		await tellViews(host.ctx, voice, room);
		const sfu = callSfu(host);
		const regame = await followRecordGame(host.ctx, host.env, room);
		if (hasMedia(voice)) await tellModeration(host.ctx, room, voiceSockets(host.ctx));
		if (voice && hasMedia(voice) && sfu) await syncAll(host, sfu, room);
		if (regame) await tellTranscribing(host.ctx, host.env, voiceSockets(host.ctx), namesOf(room));
	});
}

/** A socket closed: when it was a speaker's last voice socket, everyone stops receiving it. */
export function voiceSocketGone(
	host: VoiceHost,
	ws: WebSocket,
	room: RoomState | undefined
): Promise<void> {
	const who = ws.deserializeAttachment() as Attachment | null;
	// A stream's page has gone: what it was sent stops, and it can open nothing said after.
	if (room && who?.role === 'stream') return syncCall(host, room);
	if (!room || !who || (who.role !== 'host' && who.role !== 'player') || !who.voice)
		return Promise.resolve();
	const speaker = speakerOf(who);
	return serial(host.ctx, async () => {
		const still = voiceSockets(host.ctx).some(
			(s) => s.speaker === speaker && s.ws !== ws && s.ws.readyState === WebSocket.OPEN
		);
		if (!still) await drop(host, callSfu(host), room, speaker);
	});
}

/**
 * The call moved to the Storyteller's program (call-host.ts), or back to our servers: every
 * device joins again, as it does when its room socket comes back.
 */
export function callMoved(host: VoiceHost, room: RoomState): Promise<void> {
	return serial(host.ctx, async () => {
		const ours = sfuOf(host.env);
		// Recording listens on our call service, so its streams there stop with the call.
		if (ours && callHostId(host.ctx)) await streamsFor(host, ours, room, true);
		await host.ctx.storage.delete(SFU_KEY);
		tellSlow(host.ctx, { pubs: {} });
		// A shared screen went over the connections that just ended.
		const before = await host.ctx.storage.get<VoiceState>(VOICE_KEY);
		const voice = before?.screen ? stopScreen(before, before.screen) : before;
		if (voice && voice !== before) await host.ctx.storage.put(VOICE_KEY, voice);
		// A stream's pages leave where the call was; the views tell them that it is on again.
		await tellPages(host.ctx, room, voice, false);
		await tellViews(host.ctx, voice, room);
		// Recording waits while the program carries the call (room-record.ts), so its mark goes too.
		await tellTranscribing(host.ctx, host.env, voiceSockets(host.ctx), namesOf(room));
		const ready = await callReady(host, room);
		for (const { ws } of voiceSockets(host.ctx)) send(ws, ready);
	});
}
