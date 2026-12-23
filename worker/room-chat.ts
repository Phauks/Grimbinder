/**
 * Room chat (see src/lib/core/sync/room-chat.ts): the room passes each message to the devices
 * whose people would hear its sender now, or privately to one person, and keeps none of them.
 * For edits, reactions and pins it remembers, in memory only and never the text, who got each recent
 * line, so a change reaches exactly the same people. It doesn't wait behind the voice queue
 * (room-voice.ts), whose SFU calls can take seconds.
 */
import {
	canChat,
	canMessage,
	canSpectatorChat,
	chatRate,
	chatRecipients,
	chatScope,
	cleanChatText,
	PRIVATE,
	SPECTATORS,
	spectatorRecipients,
	type ChatMessage
} from '../src/lib/core/sync/room-chat.ts';
import type { VoiceMember, VoiceState } from '../src/lib/core/sync/room-voice.ts';
import type {
	VoiceClientMessage,
	VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import { sendText } from './room-sockets.ts';

/** Recent send times per speaker, per room: kept in memory only, like the room's other limits. */
const paces = new WeakMap<DurableObjectState, Map<string, number[]>>();

/** Who sent and who got each recent line, per room, newest last: in memory only. */
const lines = new WeakMap<DurableObjectState, Map<string, { from: string; to: string[] }>>();
/** Edits, reactions and pins work on this many recent lines per room. */
const LINES_KEPT = 500;

/** A device in the voice room, by speaker id. */
export interface ChatSocket {
	ws: WebSocket;
	speaker: string;
}

type ChatClientMessage = Extract<
	VoiceClientMessage,
	{ type: 'voice-chat' | 'voice-chat-edit' | 'voice-chat-react' | 'voice-chat-pin' }
>;

function paced(ctx: DurableObjectState, sender: string, now: number): boolean {
	const pace = paces.get(ctx) ?? new Map<string, number[]>();
	paces.set(ctx, pace);
	const rate = chatRate(pace.get(sender) ?? [], now);
	pace.set(sender, rate.times);
	return rate.allowed;
}

function remember(ctx: DurableObjectState, id: string, from: string, to: string[]): void {
	const kept = lines.get(ctx) ?? new Map<string, { from: string; to: string[] }>();
	lines.set(ctx, kept);
	kept.set(id, { from, to });
	if (kept.size > LINES_KEPT) kept.delete(kept.keys().next().value!);
}

function tell(sockets: ChatSocket[], to: Iterable<string>, message: VoiceServerMessage): void {
	const out = JSON.stringify(message);
	const who = new Set(to);
	for (const socket of sockets) if (who.has(socket.speaker)) sendText(socket.ws, out);
}

/**
 * `sender` typed, changed, pinned or reacted to a line: passes it on, or tells the sender it can't go
 * (voice off, not allowed now, too fast, empty, or a line the room no longer knows). With
 * nobody else to read it, it still reaches the sender, as in any chat. The
 * spectators' chat goes to the Storyteller and every spectator, never to a seat; a private
 * message only to its two people.
 */
export async function relayChat(
	ctx: DurableObjectState,
	voice: VoiceState | undefined,
	roster: VoiceMember[],
	sockets: ChatSocket[],
	ws: WebSocket,
	sender: string,
	message: ChatClientMessage
): Promise<void> {
	const spectators = message.type === 'voice-chat' && message.channel === SPECTATORS;
	const reason =
		message.type !== 'voice-chat'
			? 'voice-chat-change'
			: message.to
				? 'voice-chat-private'
				: spectators
					? 'voice-chat-spectators'
					: 'voice-chat';
	const refuse = () =>
		sendText(ws, JSON.stringify({ type: 'voice-error', reason } satisfies VoiceServerMessage));
	if (!voice) return refuse();
	const now = Date.now();

	if (message.type !== 'voice-chat') {
		const line = lines.get(ctx)?.get(message.id);
		if (!line || !line.to.includes(sender)) return refuse();
		if (message.type === 'voice-chat-edit') {
			const text = cleanChatText(message.text);
			if (line.from !== sender || !text || !paced(ctx, sender, now)) return refuse();
			return tell(sockets, line.to, { type: 'voice-chat-edit', id: message.id, text, at: now });
		}
		if (!paced(ctx, sender, now)) return refuse();
		if (message.type === 'voice-chat-pin') {
			return tell(sockets, line.to, { type: 'voice-chat-pin', id: message.id, on: message.on });
		}
		return tell(sockets, line.to, {
			type: 'voice-chat-react',
			id: message.id,
			from: sender,
			emoji: message.emoji,
			on: message.on
		});
	}

	const text = cleanChatText(message.text);
	const everyone = [...new Set(sockets.map((s) => s.speaker))];
	const { to: privateTo } = message;
	const allowed = privateTo
		? canMessage(voice, roster, sender, privateTo) && everyone.includes(privateTo)
		: spectators
			? canSpectatorChat(voice, roster, sender)
			: canChat(voice, roster, sender);
	if (!text || !allowed || !paced(ctx, sender, now)) return refuse();
	const to = [
		...new Set([
			sender,
			...(privateTo
				? [privateTo]
				: spectators
					? spectatorRecipients(voice, roster, everyone)
					: chatRecipients(voice, roster, sender, everyone))
		])
	];
	const line: ChatMessage = {
		id: crypto.randomUUID().slice(0, 12),
		from: sender,
		text,
		at: now,
		scope: privateTo ? PRIVATE : spectators ? SPECTATORS : chatScope(voice, roster, sender),
		...(privateTo && { to: privateTo }),
		...(message.replyTo && { replyTo: message.replyTo })
	};
	remember(ctx, line.id, sender, to);
	tell(sockets, to, { type: 'voice-chat', message: line });
}
