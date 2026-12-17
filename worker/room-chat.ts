/**
 * Room chat (see src/lib/core/sync/room-chat.ts): the room passes each message to the devices
 * whose people would hear its sender speak now, and keeps none of them. It doesn't wait behind
 * the voice queue (room-voice.ts), whose SFU calls can take seconds.
 */
import {
	canChat,
	canSpectatorChat,
	chatRate,
	chatRecipients,
	chatScope,
	cleanChatText,
	SPECTATORS,
	spectatorRecipients,
	type ChatChannel,
	type ChatMessage
} from '../src/lib/core/sync/room-chat.ts';
import type { VoiceMember, VoiceState } from '../src/lib/core/sync/room-voice.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import { sendText } from './room-sockets.ts';

/** Recent send times per speaker, per room: kept in memory only, like the room's other limits. */
const paces = new WeakMap<DurableObjectState, Map<string, number[]>>();

/** A device in the voice room, by speaker id. */
export interface ChatSocket {
	ws: WebSocket;
	speaker: string;
}

/**
 * `sender` typed `raw` in `channel`: passes it on, or tells the sender it can't go (voice off,
 * not allowed now, too fast or empty). The spectators' chat goes to the Storyteller and every
 * spectator, never to a seat.
 */
export async function relayChat(
	ctx: DurableObjectState,
	voice: VoiceState | undefined,
	roster: VoiceMember[],
	sockets: ChatSocket[],
	ws: WebSocket,
	sender: string,
	raw: string,
	channel: ChatChannel = 'room'
): Promise<void> {
	const spectators = channel === SPECTATORS;
	const reason = spectators ? 'voice-chat-spectators' : 'voice-chat';
	const refuse = () =>
		sendText(ws, JSON.stringify({ type: 'voice-error', reason } satisfies VoiceServerMessage));
	const text = cleanChatText(raw);
	const allowed = spectators
		? canSpectatorChat(roster, sender)
		: voice && canChat(voice, roster, sender);
	if (!voice || !text || !allowed) return refuse();
	const pace = paces.get(ctx) ?? new Map<string, number[]>();
	paces.set(ctx, pace);
	const now = Date.now();
	const rate = chatRate(pace.get(sender) ?? [], now);
	pace.set(sender, rate.times);
	if (!rate.allowed) return refuse();
	const everyone = [...new Set(sockets.map((s) => s.speaker))];
	const to = new Set([
		sender,
		...(spectators
			? spectatorRecipients(roster, everyone)
			: chatRecipients(voice, roster, sender, everyone))
	]);
	if (to.size === 1) return refuse();
	const message: ChatMessage = {
		id: crypto.randomUUID().slice(0, 12),
		from: sender,
		text,
		at: now,
		scope: spectators ? SPECTATORS : chatScope(voice, roster, sender)
	};
	const out = JSON.stringify({ type: 'voice-chat', message } satisfies VoiceServerMessage);
	for (const socket of sockets) if (to.has(socket.speaker)) sendText(socket.ws, out);
}
