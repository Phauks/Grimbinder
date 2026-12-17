/**
 * Room chat for online play (Trevor, 2026-12-17: "Develop room chat"). Typed messages follow the
 * same rules as voice (room-voice.ts): a message reaches exactly the people who would hear its
 * sender speak right now, so players without a microphone can still talk privately in a room,
 * and nobody can read a room they aren't in. Town's chat is everyone's; at night only the
 * Storyteller's call can type. The room relays each message and keeps none: a phone shows only
 * what arrived while it was in its current room, and forgets it on leaving (the write-up's
 * recommendation, as at a real table).
 */
import { receives, STORYTELLER, TOWN, type VoiceMember, type VoiceState } from './room-voice.ts';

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
	/** Where it was said: Town, a room id, the Storyteller's call, or the spectators' chat. */
	scope: string;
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
	return (voice.call?.length ?? 0) > 0 && (who === STORYTELLER || voice.call!.includes(who));
}

/** Where `who`'s words go now: the Storyteller's call, their room, or Town. */
export function chatScope(voice: VoiceState, members: readonly VoiceMember[], who: string): string {
	if (inCall(voice, who)) return CALL;
	const member = members.find((m) => m.memberId === who);
	if (who === STORYTELLER || !member?.seated) return TOWN;
	const at = voice.at[who];
	return at && voice.rooms.some((room) => room.id === at) ? at : TOWN;
}

/**
 * Who receives a message `sender` types now, besides `sender`: everyone in `everyone` who would
 * hear them speak. Empty when nobody would, such as at night outside the Storyteller's call.
 */
export function chatRecipients(
	voice: VoiceState,
	members: readonly VoiceMember[],
	sender: string,
	everyone: readonly string[]
): string[] {
	return everyone.filter((who) => receives(voice, members, who, sender, 'audio'));
}

/**
 * Whether `who` may type now. At night only the Storyteller's call (the Storyteller included);
 * by day anyone heard in their room, so a spectator only when spectators may speak.
 */
export function canChat(voice: VoiceState, members: readonly VoiceMember[], who: string): boolean {
	if (who === STORYTELLER) return voice.phase === 'day' || inCall(voice, who);
	const member = members.find((m) => m.memberId === who);
	if (!member) return false;
	if (inCall(voice, who)) return true;
	if (voice.phase === 'night') return false;
	return member.seated || voice.spectatorsSpeak === true;
}

function isSpectator(members: readonly VoiceMember[], who: string): boolean {
	return members.some((m) => m.memberId === who && !m.seated);
}

/**
 * Whether `who` may use the spectators' chat: anyone without a seat and the Storyteller, by day
 * or night (spectators aren't in the game, and players never read it).
 */
export function canSpectatorChat(members: readonly VoiceMember[], who: string): boolean {
	return who === STORYTELLER || isSpectator(members, who);
}

/** Who receives the spectators' chat among `everyone`: the Storyteller and every spectator. */
export function spectatorRecipients(
	members: readonly VoiceMember[],
	everyone: readonly string[]
): string[] {
	return everyone.filter((who) => canSpectatorChat(members, who));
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
