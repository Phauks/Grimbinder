/**
 * A room's chat and quick emoji on its voice sockets (relayed by room-chat.ts): who may write and read it, from
 * the call's state and what the Storyteller and the admins took from someone.
 */
import { chatScope } from '../src/lib/core/sync/room-chat.ts';
import { chatOn, TOWN, type VoiceState } from '../src/lib/core/sync/room-voice.ts';
import { isRemoved } from '../src/lib/core/sync/room-voice-moderation.ts';
import type {
	VoiceClientMessage,
	VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { followedBy } from '../src/lib/core/sync/room-follow.ts';
import { keepsPrivateChat } from '../src/lib/core/sync/slow-chat.ts';
import { socketAccount } from './room-accounts.ts';
import { blocksWriter, setChatBlocks } from './room-chat-blocks.ts';
import { readersOf } from './room-follow.ts';
import { noteWriter } from './room-chat-accounts.ts';
import { relayChat, relayReaction, relayTyping } from './room-chat.ts';
import { writesSuspended } from './room-listing.ts';
import { sendText } from './room-sockets.ts';
import { linesFor, type ChatHost } from './room-kept-chat.ts';
import { tellWritten } from './room-slow-news.ts';
import type { VoiceEnv } from './room-voice.ts';
import { loadModeration } from './room-voice-moderation.ts';
import { callTown, heardIn, speakerTown } from './room-voice-towns.ts';

const VOICE_KEY = 'voice';

const CHAT_TYPES = [
	'voice-chat',
	'voice-chat-edit',
	'voice-chat-react',
	'voice-chat-pin',
	'voice-chat-delete',
	'voice-chat-blocks',
	'voice-chat-typing',
	'voice-react'
] as const;
type ChatMessage = Extract<VoiceClientMessage, { type: (typeof CHAT_TYPES)[number] }>;

export function isChatMessage(message: VoiceClientMessage): message is ChatMessage {
	return (CHAT_TYPES as readonly string[]).includes(message.type);
}

export async function chatMessage(
	host: ChatHost & { env: VoiceEnv },
	ws: WebSocket,
	whole: RoomState,
	sockets: { ws: WebSocket; speaker: string }[],
	speaker: string,
	message: ChatMessage
): Promise<void> {
	const { ctx, env } = host;
	if (message.type === 'voice-chat-blocks') return setChatBlocks(ctx, speaker, message);
	const [call, mod, suspended] = await Promise.all([
		host.ctx.storage.get<VoiceState>(VOICE_KEY),
		loadModeration(host.ctx),
		writesSuspended(host, ws)
	]);
	// What people write stays in their town.
	const { town, room, roster } = callTown(whole, speakerTown(ctx, whole, speaker));
	const voice = heardIn(call, town);
	const readers = sockets.filter((s) => !isRemoved(mod, s.speaker));
	if (message.type === 'voice-chat-typing') {
		// Nobody waits for words that a suspended account can't send.
		if (!suspended) relayTyping(host.ctx, voice, room, roster, readers, speaker, message);
		return;
	}
	if (message.type === 'voice-react') {
		if (!suspended) relayReaction(host.ctx, voice, roster, readers, speaker, message.emoji);
		return;
	}
	// Someone out of the call can't type, nor read what others type.
	const heard =
		message.type !== 'voice-chat-delete' && (suspended || isRemoved(mod, speaker))
			? undefined
			: voice;
	const keeps = keepsPrivateChat(room);
	const to = message.type === 'voice-chat' ? message.to : undefined;
	const account = socketAccount(ctx, ws);
	const people = {
		room,
		roster,
		removed: mod?.removed ?? [],
		...(account && { account }),
		blocked: keeps && !!to && (await blocksWriter(ctx, env, to, speaker)),
		readers: message.type === 'voice-chat' ? await readersOf(host, room, speaker) : []
	};
	const line = relayChat(host, heard, people, readers, ws, speaker, message);
	if (!line || !keeps) return;
	if (account) ctx.waitUntil(noteWriter(ctx, env, account));
	if (to && !people.blocked) ctx.waitUntil(tellWritten(ctx, env, room, { to, from: speaker }));
}

/**
 * `speaker`'s device connected in Town: the messages they missed there, and any they still have. A
 * slow game's private ones too, even when there are none, as some may have been deleted. A
 * follower gets their player's as well (room-follow.ts).
 */
export async function sendKeptChat(
	host: ChatHost,
	call: VoiceState | undefined,
	whole: RoomState,
	{ ws, speaker }: { ws: WebSocket; speaker: string }
): Promise<void> {
	const { town, room, roster } = callTown(whole, speakerTown(host.ctx, whole, speaker));
	const voice = heardIn(call, town);
	if (!voice || !chatOn(voice) || chatScope(voice, roster, speaker) !== TOWN) return;
	if (isRemoved(await loadModeration(host.ctx), speaker)) return;
	const lines = linesFor(host, speaker);
	const all = keepsPrivateChat(room);
	const player = followedBy(room, speaker);
	if (player) {
		// Town's alone, as no other is kept: the follower has them too, so none is held back.
		const since = linesFor(host, player.memberId).filter((line) => line.at >= player.since);
		const followed: VoiceServerMessage = { type: 'voice-chat-followed', lines: since };
		sendText(ws, JSON.stringify(followed));
	}
	if (!lines.length && !all) return;
	const kept: VoiceServerMessage = { type: 'voice-chat-kept', lines, ...(all && { all }) };
	sendText(ws, JSON.stringify(kept));
}
