/**
 * Who is typing (Trevor, 2026-12-23: "Like in iMessage and discord. Show when ppl are typing"),
 * in every chat: a game's (room-voice.ts) and those between accounts (worker/messages/). While
 * someone writes, their app says so every few seconds; it is passed on to exactly the people
 * their message would reach, and never what is written. Nothing is stored. Hands off the keys, an
 * emptied field or a closed chat says `stop`, and the message itself ends it too.
 */
import { chatReaches, type ChatChannel } from './room-chat.ts';
import { mayMessage } from './room-messages.ts';
import { STORYTELLER, type VoiceMember, type VoiceState } from './room-voice.ts';
import type { RoomState } from './room.ts';

/** An app says its person is still typing this often. */
export const TYPING_EVERY_MS = 3_000;
/**
 * Hands off the keys for this long is no longer typing, whatever stands in the field (Trevor,
 * 2026-12-24: it "lasted longer than the actual person was typing").
 */
export const TYPING_IDLE_MS = 2_000;
/** Someone shows as typing for this long after their app last said so, if its `stop` is lost. */
export const TYPING_SHOWN_MS = 4_500;
/** A server passes on at most one of these from one person in this long; the rest are dropped. */
export const TYPING_GAP_MS = 1_000;

/** Lets one through per person each TYPING_GAP_MS, and one stop after it. In memory only. */
export class TypingPace {
	readonly #last = new Map<string, { at: number; typing: boolean }>();

	allows(who: string, now: number, stop = false): boolean {
		for (const [other, { at }] of this.#last) {
			if (now - at >= TYPING_SHOWN_MS) this.#last.delete(other);
		}
		const last = this.#last.get(who);
		if (stop) {
			if (!last?.typing) return false;
			last.typing = false;
			return true;
		}
		if (last && now - last.at < TYPING_GAP_MS) return false;
		this.#last.set(who, { at: now, typing: true });
		return true;
	}
}

/** Which of a game's chats someone types in: `private` is theirs with whoever is told. */
export type TypingChat = ChatChannel | 'private';

/**
 * Who among `everyone` is told that `sender` types in a game's chat now, and which chat it is
 * to them; nobody when a message of theirs couldn't go there. The Storyteller chat is the
 * room's own (storyteller-chat.ts): with or without the call's chat, and only both ways.
 */
export function typingReaches(
	voice: VoiceState | undefined,
	room: RoomState,
	roster: readonly VoiceMember[],
	everyone: readonly string[],
	sender: string,
	{ channel, to }: { channel?: ChatChannel; to?: string }
): { chat: TypingChat; to: string[] } {
	if (to !== undefined && (to === STORYTELLER || sender === STORYTELLER)) {
		const member = room.members.find((m) => m.memberId === (to === STORYTELLER ? sender : to));
		const allowed =
			!!room.storytellerTwoWay && !!member && (to !== STORYTELLER || mayMessage(room, member));
		return { chat: 'private', to: allowed ? everyone.filter((who) => who === to) : [] };
	}
	return {
		chat: to !== undefined ? 'private' : (channel ?? 'room'),
		to: (voice && chatReaches(voice, roster, everyone, sender, { channel, to })) ?? []
	};
}
