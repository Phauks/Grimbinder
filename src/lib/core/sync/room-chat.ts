/**
 * Room chat for online play (Trevor, 2026-12-17: "Develop room chat"). Typed messages follow the
 * same rules as voice (room-voice.ts): a message reaches exactly the people who would hear its
 * sender speak right now, so players without a microphone can still talk privately in a room,
 * and nobody can read a room they aren't in. Town's chat is everyone's; at night only the
 * Storyteller's call can type. The room relays each message and keeps only Town's, while the
 * game goes on, for people whose connection was lost, and in a slow game the private ones too
 * (slow-chat.ts, worker/room-kept-chat.ts): a phone shows only what was said to it in its current
 * room, and forgets it on leaving (the write-up's recommendation, as at a real table).
 */
import { talkOf, talkSeenBy } from './room-voice-talk-state.ts';
import {
	chatOn,
	communicationOf,
	modeOf,
	spectatorsMay,
	reaches,
	silenced,
	isStoryteller,
	STORYTELLER,
	TOWN,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';

/** A message is cut to this many characters. */
export const MAX_CHAT_TEXT = 500;
/** At most this many messages from one person... */
export const CHAT_BURST = 8;
/** ...in this many milliseconds. */
export const CHAT_WINDOW_MS = 10_000;
/** The scope of the Storyteller's call. */
export const CALL = 'call';
/**
 * The scope of the spectators' chat (Trevor, 2026-12-17: "spectators could have their own chat
 * as well, separate from the game, but viewable by storyteller"): people without a seat talk
 * among themselves, the Storyteller reads and answers, and no player ever receives it.
 */
export const SPECTATORS = 'spectators';

/**
 * The scope of a private message between two people (Trevor, 2026-12-17, on botc.app's
 * neighbour whispers): only its sender and the one it's to receive it.
 */
export const PRIVATE = 'private';
/** The reactions a line can get: a fixed set, so a reaction can't carry a message of its own. */
export const REACTIONS = ['👍', '👎', '😂', '🤔', '😮', '❤️', '👀'] as const;
export type Reaction = (typeof REACTIONS)[number];

/** Which chat a message is typed in: the room's (by voice rules) or the spectators'. */
export type ChatChannel = 'room' | typeof SPECTATORS;

/** One message as a phone receives it. */
export interface ChatMessage {
	/** Made by the room, unique in it. */
	id: string;
	/** The sender's speaker id: a member id, or the Storyteller. */
	from: string;
	text: string;
	/** When the room passed it on, in ms since the epoch. */
	at: number;
	/**
	 * Where it was said: Town, a room id, a private talk's id, the Storyteller's call, the spectators' chat, or
	 * private (to `to`).
	 */
	scope: string;
	/** A private message's other person, by speaker id. */
	to?: string;
	/** The line it answers, by id: phones show it from their own chat, when they have it. */
	replyTo?: string;
	/** A player asks the Storyteller for a word in private (the Storyteller chat only). */
	consult?: true;
}

/** A message's text, trimmed and cut to length; `null` when empty. */
export function cleanChatText(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	// Control characters are dropped, line breaks kept.
	// eslint-disable-next-line no-control-regex
	const bare = raw.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '');
	const text = bare.trim().slice(0, MAX_CHAT_TEXT).trim();
	return text || null;
}

function inCall(voice: VoiceState, who: string): boolean {
	return (voice.call?.length ?? 0) > 0 && (isStoryteller(who) || voice.call!.includes(who));
}

/** Where `who`'s words go now: the Storyteller's call, their private talk, their room, or Town. */
export function chatScope(voice: VoiceState, members: readonly VoiceMember[], who: string): string {
	if (inCall(voice, who)) return CALL;
	const talk = talkOf(voice, who);
	if (talk) return talk.id;
	const member = members.find((m) => m.memberId === who);
	if (isStoryteller(who) || !member?.seated) return TOWN;
	const at = voice.at[who];
	return at && voice.rooms.some((room) => room.id === at) ? at : TOWN;
}

/**
 * Who receives a message `sender` types now, besides `sender`: everyone in `everyone` it reaches
 * as the game's typed chat works in this phase (the same rooms and call as voice). Empty when it
 * reaches nobody, such as at night outside the Storyteller's call.
 */
export function chatRecipients(
	voice: VoiceState,
	members: readonly VoiceMember[],
	sender: string,
	everyone: readonly string[]
): string[] {
	return everyone.filter((who) => reaches(voice, members, who, sender, 'chat'));
}

/** Whether `who` may type now: chat is on, and they may send on it (`maySendOn`). */
export function canChat(voice: VoiceState, members: readonly VoiceMember[], who: string): boolean {
	return chatOn(voice) && maySendOn(voice, members, who, 'chat');
}

/**
 * Whether `who` may send on `channel` now. With it open in the game, anyone heard in their room,
 * so a spectator only when spectators may; limited to the call, only the Storyteller's call (the
 * Storyteller included); off, nobody.
 */
export function maySendOn(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string,
	channel: 'voice' | 'video' | 'chat'
): boolean {
	const mode = modeOf(voice, channel);
	if (mode === 'off') return false;
	if (isStoryteller(who)) return mode === 'open' || inCall(voice, who) || !!talkOf(voice, who);
	const member = members.find((m) => m.memberId === who);
	if (!member) return false;
	if (inCall(voice, who)) return true;
	// The game's dead may not speak: only in the Storyteller's call, where only they read it.
	if (silenced(voice, members, who)) return false;
	if (talkOf(voice, who)) return true;
	if (mode === 'call') return false;
	if (member.seated) return true;
	// Watching a private talk, they only hear it, whatever the game allows in Town.
	return spectatorsMay(communicationOf(voice), channel) && !talkSeenBy(voice, who);
}

/**
 * The players seated either side of `who`, skipping seats with nobody in the room; none for a
 * spectator. Seats count whether their player is alive or dead.
 */
export function neighboursOf(members: readonly VoiceMember[], who: string): string[] {
	const seated = members
		.filter((m) => m.seated && m.seat !== undefined)
		.sort((a, b) => a.seat! - b.seat!);
	const at = seated.findIndex((m) => m.memberId === who);
	if (at < 0 || seated.length < 2) return [];
	const before = seated[(at - 1 + seated.length) % seated.length].memberId;
	const after = seated[(at + 1) % seated.length].memberId;
	return [...new Set([before, after])];
}

/**
 * Whether `from` may send a private message through the call to `to` now: between players, as
 * the game's `private` says for this phase. Never with the Storyteller: the room keeps that chat
 * for the game (storyteller-chat.ts), with or without the call, except in the waiting room's
 * call (`storytellerPrivate`).
 */
export function canMessage(
	voice: VoiceState,
	members: readonly VoiceMember[],
	from: string,
	to: string
): boolean {
	if (from === to || !chatOn(voice)) return false;
	const isMember = (who: string) => members.some((m) => m.memberId === who);
	// All the Storytellers share the chat with each player, as STORYTELLER.
	if (!isStoryteller(from) && !isMember(from)) return false;
	if (to !== STORYTELLER && !isMember(to)) return false;
	if (isStoryteller(from) && isStoryteller(to)) return false;
	if (isStoryteller(from) || to === STORYTELLER) return voice.storytellerPrivate === true;
	const seated = (who: string) => members.some((m) => m.memberId === who && m.seated);
	if (!seated(from) || !seated(to)) return false;
	const rule = communicationOf(voice)[voice.phase].private;
	if (rule === 'anyone') return true;
	return rule === 'neighbours' && neighboursOf(members, from).includes(to);
}

/** Everyone in `everyone` that `from` may message privately now. */
export function messageable(
	voice: VoiceState,
	members: readonly VoiceMember[],
	from: string,
	everyone: readonly string[]
): string[] {
	return everyone.filter((to) => canMessage(voice, members, from, to));
}

function isSpectator(members: readonly VoiceMember[], who: string): boolean {
	return members.some((m) => m.memberId === who && !m.seated);
}

/**
 * Whether `who` may use the spectators' chat, when the game has one: anyone without a seat and
 * the Storyteller, by day or night (spectators aren't in the game, and players never read it).
 */
export function canSpectatorChat(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string
): boolean {
	if (!communicationOf(voice).spectatorChat || !chatOn(voice)) return false;
	return isStoryteller(who) || isSpectator(members, who);
}

/** Who receives the spectators' chat among `everyone`: the Storyteller and every spectator. */
export function spectatorRecipients(
	voice: VoiceState,
	members: readonly VoiceMember[],
	everyone: readonly string[]
): string[] {
	return everyone.filter((who) => canSpectatorChat(voice, members, who));
}

/**
 * Who else among `everyone` a message from `from` reaches now, in the call's chat, the
 * spectators' (`channel`) or a private one (`to`); undefined when it may not be sent. That
 * they type is told to the same people (chat-typing.ts).
 */
export function chatReaches(
	voice: VoiceState,
	members: readonly VoiceMember[],
	everyone: readonly string[],
	from: string,
	{ channel, to }: { channel?: ChatChannel; to?: string }
): string[] | undefined {
	const others = everyone.filter((who) => who !== from);
	if (to !== undefined) {
		return canMessage(voice, members, from, to) && others.includes(to) ? [to] : undefined;
	}
	if (channel === SPECTATORS) {
		return canSpectatorChat(voice, members, from)
			? spectatorRecipients(voice, members, others)
			: undefined;
	}
	return canChat(voice, members, from) ? chatRecipients(voice, members, from, others) : undefined;
}

/** `raw` when it is one of the reactions a line can get. */
export function cleanReaction(raw: unknown): Reaction | null {
	return REACTIONS.includes(raw as Reaction) ? (raw as Reaction) : null;
}

/**
 * Whether one more message from a sender is allowed at `now`, given when their recent ones
 * went (`times`, oldest first); returns the times to keep, with `now` added when allowed.
 */
export function chatRate(
	times: readonly number[],
	now: number
): { allowed: boolean; times: number[] } {
	const recent = times.filter((t) => now - t < CHAT_WINDOW_MS);
	if (recent.length >= CHAT_BURST) return { allowed: false, times: recent };
	return { allowed: true, times: [...recent, now] };
}
