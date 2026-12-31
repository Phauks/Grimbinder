/**
 * Quick emoji reactions in the call (Trevor, 2026-12-23: "we could add emoji reactions"): an emoji
 * from the chat's fixed set, shown on its sender's face or seat for a moment. It goes to the
 * people who see or hear its sender now, by the same rules (room-voice.ts), so it tells nobody of
 * a private talk and nothing passes among the table at night. The room keeps none.
 */
import { maySendOn } from './room-chat.ts';
import { hasMedia, reaches, type VoiceMember, type VoiceState } from './room-voice.ts';

/** How long a reaction shows. */
export const REACTION_SHOWN_MS = 4_000;

/** A reaction is seen where a face would be, and in a game without cameras, where a voice is heard. */
const CHANNELS = ['video', 'voice'] as const;

/** Whether `who` may be seen or heard in the call now. */
export function mayBeNoticed(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string
): boolean {
	return CHANNELS.some((channel) => maySendOn(voice, members, who, channel));
}

/** Whether `listener` sees or hears `who` in the call now; everyone notices themselves. */
export function notices(
	voice: VoiceState,
	members: readonly VoiceMember[],
	listener: string,
	who: string
): boolean {
	return (
		listener === who || CHANNELS.some((channel) => reaches(voice, members, listener, who, channel))
	);
}

/** Whether `who` may react now: the call is on with reactions, and they may be seen or heard in it. */
export function canReact(voice: VoiceState, members: readonly VoiceMember[], who: string): boolean {
	return !voice.noReactions && hasMedia(voice) && mayBeNoticed(voice, members, who);
}

/** The room lets people react, as it does until someone says otherwise, or stops them all. */
export function allowReactions(voice: VoiceState, on: boolean): VoiceState {
	const next = { ...voice };
	if (on) delete next.noReactions;
	else next.noReactions = true;
	return next;
}

/** Who among `everyone` gets a reaction of `sender`, themselves included; nobody when they may not. */
export function reactionReaches(
	voice: VoiceState,
	members: readonly VoiceMember[],
	everyone: readonly string[],
	sender: string
): string[] {
	if (!canReact(voice, members, sender)) return [];
	return everyone.filter((who) => notices(voice, members, who, sender));
}
