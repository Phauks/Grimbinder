/** What the room's devices and the page it is streamed through ask of a stream (room-stream.ts). */
import {
	allowStreaming,
	chooseStreamed,
	endStream,
	setStreamLayout,
	setStreamTown,
	startStream
} from '../src/lib/core/stream/stream-rules.ts';
import { parseStreamMessage } from '../src/lib/core/stream/stream-protocol.ts';
import { isTown } from '../src/lib/core/sync/room-game-towns.ts';
import { hasRelay } from '../src/lib/core/sync/call-host.ts';
import { parseVoiceMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import { carriesPeople, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { callHostId, callSfu } from './call-host.ts';
import { iceServers } from './realtime-sfu.ts';
import { checkedChoice } from './room-record.ts';
import type { Attachment } from './room-sockets.ts';
import { takeChat } from './room-stream-chat.ts';
import {
	changeStream,
	linkOf,
	loadPages,
	noteAccount,
	offerHolds,
	pageJoins,
	putAside,
	savePages,
	streamAccountGone,
	streamAvailable,
	tellPage,
	tellPages
} from './room-stream.ts';
import { serial } from './room-voice-queue.ts';
import { rosterOf } from './room-voice-roster.ts';
import { loadSfu, loadVoice, syncCall, type VoiceHost } from './room-voice.ts';
import { voiceBudget } from './voice-budget.ts';

/** A streaming message from someone in the room. */
export async function streamMessage(
	host: VoiceHost,
	ws: WebSocket,
	who: Attachment,
	raw: unknown,
	room: RoomState
): Promise<void> {
	const message = parseStreamMessage(raw);
	if (!message || !streamAvailable(host.env)) return;
	if (who.role !== 'host' && who.role !== 'player') return;
	const speaker = who.role === 'host' ? STORYTELLER : who.memberId;
	// Another Storyteller allows and ends a stream, but makes none and isn't on it.
	if (who.role === 'host' && who.co && !['stream-allow', 'stream-end'].includes(message.type))
		return;
	const now = Date.now();
	let changed = false;
	switch (message.type) {
		case 'stream-allow':
			if (speaker === STORYTELLER)
				changed = await changeStream(host, room, (s) => allowStreaming(s, message.on));
			break;
		case 'stream-start': {
			const ask = await checkedChoice(host.ctx, host.env, ws, message);
			await noteAccount(host, ws, speaker, ask.agreed && ask.adult);
			changed = await changeStream(host, room, (s) => startStream(s, speaker, ask, now));
			break;
		}
		case 'stream-end':
			changed = await changeStream(host, room, (s) => endStream(s, speaker));
			break;
		case 'stream-layout':
			changed = await changeStream(host, room, (s) => setStreamLayout(s, speaker, message.layout));
			break;
		case 'stream-town': {
			const town = message.town ?? undefined;
			if (town !== undefined && !isTown(room, town)) return;
			changed = await changeStream(host, room, (s) => setStreamTown(s, speaker, town));
			break;
		}
		case 'stream-me': {
			const choice = await checkedChoice(host.ctx, host.env, ws, message);
			await noteAccount(host, ws, speaker, choice.adult && (choice.voice || choice.camera));
			changed = await changeStream(host, room, (s) => chooseStreamed(s, speaker, choice, now));
			break;
		}
		case 'stream-chat': {
			// Only the pages show it: nobody in the room is told, and the call sends nothing new.
			const { storage } = host.ctx;
			if (await takeChat(storage, await linkOf(storage, room), speaker, message.chat))
				await tellPages(host.ctx, room, await loadVoice(host.ctx));
		}
	}
	if (changed) await streamChanged(host, room);
}

/** Who or what the pages stream changed: they show it, and the call sends them no more than that. */
async function streamChanged(host: VoiceHost, room: RoomState): Promise<void> {
	await tellPages(host.ctx, room, await loadVoice(host.ctx));
	await syncCall(host, room);
}

/** An account was deleted while this room may stream it. */
export async function accountGone(host: VoiceHost, room: RoomState, account: string) {
	if (await streamAccountGone(host, room, account)) await streamChanged(host, room);
}

/** The room was saved: the pages show it, in the background. */
export function tellPagesNow({ ctx }: Pick<VoiceHost, 'ctx'>, room: RoomState): void {
	ctx.waitUntil(loadVoice(ctx).then((voice) => tellPages(ctx, room, voice)));
}

/** A page opened with its link's secret (by its hash): it is shown the game, or turned away. */
export async function pageHello(
	host: VoiceHost,
	ws: WebSocket,
	room: RoomState,
	hash: string
): Promise<void> {
	if (await pageJoins(host, ws, room, hash))
		await tellPages(host.ctx, room, await loadVoice(host.ctx));
}

/** A page's part of the call: it only ever receives, so all it sends is its connection's. */
export async function pageMessage(
	host: VoiceHost,
	ws: WebSocket,
	page: string,
	raw: unknown,
	room: RoomState
): Promise<void> {
	const message = parseVoiceMessage(raw);
	if (!message) return;
	const { ctx } = host;
	let changed = false;
	await serial(ctx, async () => {
		try {
			const sfu = callSfu(host);
			if (!sfu) return tellPage(ws, { type: 'voice-unavailable', reason: 'not-set-up' });
			const pages = await loadPages(ctx);
			const pub = pages.pubs[page];
			if (message.type === 'voice-join' && !message.sdp) {
				if (!carriesPeople(await loadVoice(ctx)))
					return tellPage(ws, { type: 'voice-unavailable', reason: 'off' });
				const onHost = callHostId(ctx) !== undefined;
				if (onHost && !message.locked)
					return tellPage(ws, { type: 'voice-unavailable', reason: 'no-lock' });
				if ((await voiceBudget(host.env)).level === 'stop')
					return tellPage(ws, { type: 'voice-unavailable', reason: 'budget' });
				const servers = await iceServers(host.env);
				// Whoever streams wasn't asked to show that computer their address: only through ours.
				if (onHost && !hasRelay(servers))
					return tellPage(ws, { type: 'voice-unavailable', reason: 'not-set-up' });
				tellPage(ws, {
					type: 'voice-ice',
					iceServers: servers,
					...(onHost && { locked: true as const })
				});
				putAside(pages, page);
				const sessionId = await sfu.newSession();
				pages.pubs[page] = { sessionId, tracks: [], ...(onHost && { hidden: true as const }) };
				pages.pulls[page] = [];
				tellPage(ws, { type: 'voice-joined' });
			} else if (message.type === 'voice-connected' && pub && !pub.connected) {
				pub.connected = true;
			} else if (message.type === 'voice-answer' && pub && pages.pending[page]) {
				const voice = await loadVoice(ctx);
				const { pubs } = await loadSfu(ctx);
				// Someone in the offer took their yes back before it was answered: none of it starts,
				// and the page connects again for the rest.
				if (!voice || !(await offerHolds(ctx, room, pubs, { voice, roster: rosterOf(room) }, page)))
					return tellPage(ws, { type: 'voice-error', reason: 'voice-answer' });
				await sfu.renegotiate(pub.sessionId, message.sdp);
				pages.pulls[page] = [...(pages.pulls[page] ?? []), ...pages.pending[page]];
				delete pages.pending[page];
				delete pages.dirty[page];
			} else return;
			await savePages(ctx, pages);
			changed = true;
		} catch (error) {
			console.error('stream', message.type, String(error));
			tellPage(ws, { type: 'voice-error', reason: message.type });
		}
	});
	if (changed) await syncCall(host, room);
}
