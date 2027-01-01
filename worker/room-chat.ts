/**
 * Room chat (see src/lib/core/sync/room-chat.ts): the room passes each message to the devices
 * whose people would hear its sender now, or privately to one person, and keeps none of them but
 * Town's, for people whose connection was lost, and a slow game's private ones
 * (room-kept-chat.ts). For edits, reactions and pins it remembers, in memory only and never the
 * text, who got each recent line, so a change reaches exactly the same people. It doesn't wait behind the voice queue
 * (room-voice.ts), whose SFU calls can take seconds.
 */
import {
	chatRate,
	chatReaches,
	chatScope,
	cleanChatText,
	PRIVATE,
	SPECTATORS,
	type ChatMessage,
	type Reaction
} from '../src/lib/core/sync/room-chat.ts';
import { editLine, pinLine, reactLine } from '../src/lib/core/sync/chat-lines.ts';
import { reactionReaches } from '../src/lib/core/sync/room-reactions.ts';
import { TypingPace, typingReaches } from '../src/lib/core/sync/chat-typing.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import {
	TOWN,
	STORYTELLER,
	type VoiceMember,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';
import type {
	VoiceClientMessage,
	VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import { stillFollowing, type Reader } from './room-follow.ts';
import { sendText } from './room-sockets.ts';
import { keepsPrivateChat } from '../src/lib/core/sync/slow-chat.ts';
import {
	changeKeptLine,
	deleteKeptLine,
	keepLine,
	keptLine,
	storytellerChanged,
	type ChatHost
} from './room-kept-chat.ts';
import { speakersOf } from './room-voice-roster.ts';

/** Recent send times per speaker, per room: kept in memory only, like the room's other limits. */
const paces = new WeakMap<DurableObjectState, Map<string, number[]>>();

interface Sent {
	/** Absent when it isn't theirs to change any more (a past Storyteller's). */
	from?: string;
	to: string[];
	/** Its writer's. */
	account?: string;
	/** Whoever got it as the player they follow (room-follow.ts); it isn't theirs to change. */
	followers?: string[];
	/** A private message. */
	isPrivate?: true;
}
/** Who sent and who got each recent line, per room, newest last: in memory only. */
const lines = new WeakMap<DurableObjectState, Map<string, Sent>>();
/** Edits, reactions and pins work on this many recent lines per room. */
const LINES_KEPT = 500;

/** A device in the voice room, by speaker id. */
export interface ChatSocket {
	ws: WebSocket;
	speaker: string;
}

type ChatClientMessage = Extract<
	VoiceClientMessage,
	{
		type:
			| 'voice-chat'
			| 'voice-chat-edit'
			| 'voice-chat-react'
			| 'voice-chat-pin'
			| 'voice-chat-delete';
	}
>;

/** Who is in the room, and what the server knows of who writes and who reads. */
interface ChatPeople {
	room: RoomState;
	roster: VoiceMember[];
	/** Those the Storyteller took out of the call. */
	removed: string[];
	/** The sender's account. */
	account?: string;
	/**
	 * In a slow game, whoever a private message is to blocked its sender: it goes no further than
	 * the sender, who isn't told.
	 */
	blocked?: boolean;
	/** Who follows a player, and may read the sender. */
	readers?: Reader[];
}

function paced(ctx: DurableObjectState, sender: string, now: number, kept = paces): boolean {
	const pace = kept.get(ctx) ?? new Map<string, number[]>();
	kept.set(ctx, pace);
	const rate = chatRate(pace.get(sender) ?? [], now);
	pace.set(sender, rate.times);
	return rate.allowed;
}

function remember(ctx: DurableObjectState, id: string, sent: Sent): void {
	const kept = lines.get(ctx) ?? new Map<string, Sent>();
	lines.set(ctx, kept);
	kept.set(id, sent);
	if (kept.size > LINES_KEPT) kept.delete(kept.keys().next().value!);
}

/** The account that wrote line `id`, in a chat of the room's or to the Storyteller, if it knows. */
export function writerOf(ctx: DurableObjectState, room: RoomState, id: string): string | undefined {
	const told = room.messages?.find((message) => message.id === id);
	return (told ?? lines.get(ctx)?.get(id) ?? keptLine({ ctx }, id))?.account;
}

/** Someone else runs the game now, and may not change what the last Storyteller wrote. */
export function newStoryteller(ctx: DurableObjectState): void {
	const recent = lines.get(ctx);
	for (const [id, { from }] of recent ?? []) if (from === STORYTELLER) recent!.delete(id);
	storytellerChanged({ ctx });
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
 * message only to its two people. Town's is for everyone in the room by its rules then, connected
 * or not, but those the Storyteller took out of the call (`removed`), and so are private ones in
 * a slow game, which keeps them. Whoever follows a player who gets one in Town or a
 * private one gets it as theirs (room-follow.ts). Returns the line, once it went.
 */
export function relayChat(
	host: ChatHost,
	voice: VoiceState | undefined,
	{ room, roster, removed, account, blocked, readers = [] }: ChatPeople,
	sockets: ChatSocket[],
	ws: WebSocket,
	sender: string,
	message: ChatClientMessage
): ChatMessage | undefined {
	const spectators = message.type === 'voice-chat' && message.channel === SPECTATORS;
	const reason =
		message.type !== 'voice-chat'
			? 'voice-chat-change'
			: message.to
				? 'voice-chat-private'
				: spectators
					? 'voice-chat-spectators'
					: 'voice-chat';
	const { ctx } = host;
	const refuse = (): undefined =>
		void sendText(ws, JSON.stringify({ type: 'voice-error', reason } satisfies VoiceServerMessage));
	const change = ({ to, followers = [], isPrivate }: Sent, news: VoiceServerMessage): undefined =>
		void tell(sockets, [...to, ...stillFollowing(room, followers, to, isPrivate)], news);
	if (!voice) return refuse();
	const now = Date.now();

	if (message.type !== 'voice-chat') {
		const line: Sent | undefined = lines.get(ctx)?.get(message.id) ?? keptLine(host, message.id);
		if (!line || !line.to.includes(sender)) return refuse();
		if (message.type === 'voice-chat-edit') {
			const text = cleanChatText(message.text);
			if (line.from !== sender || !text || !paced(ctx, sender, now)) return refuse();
			changeKeptLine(host, message.id, (all) => editLine(all, message.id, text, now));
			return change(line, { type: 'voice-chat-edit', id: message.id, text, at: now });
		}
		if (!paced(ctx, sender, now)) return refuse();
		if (message.type === 'voice-chat-delete') {
			if (line.from !== sender || !keepsPrivateChat(room)) return refuse();
			deleteKeptLine(host, message.id);
			lines.get(ctx)?.delete(message.id);
			return change(line, { type: 'voice-chat-delete', id: message.id });
		}
		if (message.type === 'voice-chat-pin') {
			changeKeptLine(host, message.id, (all) => pinLine(all, message.id, message.on));
			return change(line, { type: 'voice-chat-pin', id: message.id, on: message.on });
		}
		const { emoji, on } = message;
		changeKeptLine(host, message.id, (all) => reactLine(all, message.id, sender, emoji, on));
		return change(line, {
			type: 'voice-chat-react',
			id: message.id,
			from: sender,
			emoji,
			on
		});
	}

	const text = cleanChatText(message.text);
	const { to: privateTo } = message;
	const scope = privateTo ? PRIVATE : spectators ? SPECTATORS : chatScope(voice, roster, sender);
	const online = sockets.map((s) => s.speaker);
	const known = speakersOf(room);
	const everyone = [
		...new Set(
			scope === TOWN || (scope === PRIVATE && keepsPrivateChat(room))
				? [...online, ...known.filter((id) => !removed.includes(id))]
				: online
		)
	];
	const others = chatReaches(voice, roster, everyone, sender, message);
	if (!text || !others || !paced(ctx, sender, now)) return refuse();
	const to = blocked ? [sender] : [sender, ...others];
	const line: ChatMessage = {
		id: crypto.randomUUID().slice(0, 12),
		from: sender,
		text,
		at: now,
		scope,
		...(privateTo && { to: privateTo }),
		...(message.replyTo && { replyTo: message.replyTo })
	};
	// Only where the writer is told a follower reads along: not a talk, a place or the
	// Storyteller's call.
	const reads = (r: Reader) => scope === TOWN || (scope === PRIVATE && r.privately);
	const followers = readers.filter((r) => reads(r) && to.includes(r.player)).map((r) => r.follower);
	remember(ctx, line.id, {
		from: sender,
		to,
		...(account && { account }),
		...(followers.length && { followers }),
		...(scope === PRIVATE && { isPrivate: true })
	});
	keepLine(host, room, line, to, account);
	tell(sockets, to, { type: 'voice-chat', message: line });
	tell(sockets, followers, { type: 'voice-chat-followed', lines: [line] });
	return line;
}

/** Recent reactions per speaker, per room, apart from their messages: in memory only. */
const reactionPaces: typeof paces = new WeakMap();

/** `sender` reacts: shows it to whoever sees them now. One that can't go, or too many, is dropped. */
export function relayReaction(
	ctx: DurableObjectState,
	voice: VoiceState | undefined,
	roster: VoiceMember[],
	sockets: ChatSocket[],
	from: string,
	emoji: Reaction
): void {
	const everyone = [...new Set(sockets.map((s) => s.speaker))];
	if (!voice || !everyone.includes(from)) return;
	const to = reactionReaches(voice, roster, everyone, from);
	if (!to.length || !paced(ctx, from, Date.now(), reactionPaces)) return;
	tell(sockets, to, { type: 'voice-react', from, emoji });
}

/** When each speaker last said they type, per room: in memory only. */
const typing = new WeakMap<DurableObjectState, TypingPace>();

/**
 * `sender` types now: tells the people their message would reach, and nobody else. Nothing is
 * answered, and one that can't go is dropped, as it is only a hint.
 */
export function relayTyping(
	ctx: DurableObjectState,
	voice: VoiceState | undefined,
	room: RoomState,
	roster: VoiceMember[],
	sockets: ChatSocket[],
	sender: string,
	message: Extract<VoiceClientMessage, { type: 'voice-chat-typing' }>
): void {
	const everyone = [...new Set(sockets.map((s) => s.speaker))];
	if (!everyone.includes(sender)) return;
	const { chat, to } = typingReaches(voice, room, roster, everyone, sender, message);
	if (!to.length) return;
	const pace = typing.get(ctx) ?? new TypingPace();
	typing.set(ctx, pace);
	if (!pace.allows(sender, Date.now(), message.stop)) return;
	tell(sockets, to, {
		type: 'voice-chat-typing',
		from: sender,
		chat,
		...(message.stop && { stop: true })
	});
}
