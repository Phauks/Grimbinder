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
import type { AccountEnv } from './account/objects.ts';
import { relayChat, relayReaction, relayTyping } from './room-chat.ts';
import { writesSuspended } from './room-listing.ts';
import { sendText } from './room-sockets.ts';
import { townLinesFor, type ChatHost } from './room-town-chat.ts';
import { loadModeration } from './room-voice-moderation.ts';
import { rosterOf } from './room-voice-roster.ts';

const VOICE_KEY = 'voice';

const CHAT_TYPES = [
	'voice-chat',
	'voice-chat-edit',
	'voice-chat-react',
	'voice-chat-pin',
	'voice-chat-typing',
	'voice-react'
] as const;
type ChatMessage = Extract<VoiceClientMessage, { type: (typeof CHAT_TYPES)[number] }>;

export function isChatMessage(message: VoiceClientMessage): message is ChatMessage {
	return (CHAT_TYPES as readonly string[]).includes(message.type);
}

export async function chatMessage(
	host: ChatHost & { env: AccountEnv },
	ws: WebSocket,
	room: RoomState,
	sockets: { ws: WebSocket; speaker: string }[],
	speaker: string,
	message: ChatMessage
): Promise<void> {
	const [voice, mod, suspended] = await Promise.all([
		host.ctx.storage.get<VoiceState>(VOICE_KEY),
		loadModeration(host.ctx),
		writesSuspended(host, ws)
	]);
	const readers = sockets.filter((s) => !isRemoved(mod, s.speaker));
	if (message.type === 'voice-chat-typing') {
		// Nobody waits for words that a suspended account can't send.
		if (!suspended) relayTyping(host.ctx, voice, room, rosterOf(room), readers, speaker, message);
		return;
	}
	if (message.type === 'voice-react') {
		if (!suspended) relayReaction(host.ctx, voice, rosterOf(room), readers, speaker, message.emoji);
		return;
	}
	// Someone out of the call can't type, nor read what others type.
	const heard = suspended || isRemoved(mod, speaker) ? undefined : voice;
	const people = { room, roster: rosterOf(room), removed: mod?.removed ?? [] };
	await relayChat(host, heard, people, readers, ws, speaker, message);
}

/** `speaker`'s device connected in Town: the messages they missed there, and any they still have. */
export async function sendTownChat(
	host: ChatHost,
	voice: VoiceState | undefined,
	room: RoomState,
	{ ws, speaker }: { ws: WebSocket; speaker: string }
): Promise<void> {
	if (!voice || !chatOn(voice) || chatScope(voice, rosterOf(room), speaker) !== TOWN) return;
	if (isRemoved(await loadModeration(host.ctx), speaker)) return;
	const lines = await townLinesFor(host, speaker);
	if (lines.length)
		sendText(ws, JSON.stringify({ type: 'voice-chat-kept', lines } satisfies VoiceServerMessage));
}
