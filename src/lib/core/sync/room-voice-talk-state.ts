/**
 * The private talks in a room's call as the room keeps them (Trevor, 2026-12-22: "Yes on private
 * talks"): some players go apart to talk, by invitation, and hear and see only each other. What
 * people may do with them is in room-voice-talks.ts; this is only their shape, so
 * room-voice.ts can ask who is in one.
 */
import type { VoiceState } from './room-voice.ts';

/** Someone asked into a talk who hasn't answered. */
export interface TalkInvite {
	who: string;
	/** Who asked them. */
	by: string;
}

/** One private talk. With one person in it, they still wait for an answer and are not apart yet. */
export interface VoiceTalk {
	/** Starts with `talk-`, so it is never a room's id or Town. */
	id: string;
	/** Who is in it, by speaker id, in the order they came. */
	people: string[];
	invited: TalkInvite[];
	/** Who asks to be let in. */
	asking: string[];
	/**
	 * The spectators watching it, who hear and see its people but not the rest, and are heard by
	 * nobody. Its people are told who they are.
	 */
	watching?: string[];
	/** Those of them a player took along, who go when that player does. */
	along?: string[];
	/** When it began (a second person came), in ms since the epoch; none while waiting. */
	since?: number;
}

/** The talk `who` is in now, once it has begun. */
export function talkOf(voice: VoiceState, who: string): VoiceTalk | undefined {
	return voice.talks?.find((talk) => talk.since !== undefined && talk.people.includes(who));
}

/** The talk `who` watches as a spectator, or is in. */
export function talkSeenBy(voice: VoiceState, who: string): VoiceTalk | undefined {
	return talkOf(voice, who) ?? voice.talks?.find((talk) => talk.watching?.includes(who));
}

/**
 * `voice` with `talks`; those that ended are dropped, and none leaves no list, nor who is kept
 * out of them for a block.
 */
export function withTalks(voice: VoiceState, talks: readonly VoiceTalk[]): VoiceState {
	const on = talks.filter((talk) =>
		talk.since === undefined
			? talk.people.length > 0 && talk.invited.length > 0
			: talk.people.length > 1
	);
	const next = { ...voice };
	if (on.length) next.talks = on;
	else {
		delete next.talks;
		delete next.apart;
	}
	return next;
}

/** `who` out of the private talk they are in, wait in, or asked into. */
export function outOfTalk(voice: VoiceState, who: string): VoiceState {
	const held = (talk: VoiceTalk) =>
		talk.people.includes(who) ||
		talk.asking.includes(who) ||
		talk.invited.some((one) => one.who === who);
	if (!voice.talks?.some(held)) return voice;
	return withTalks(
		voice,
		voice.talks.map((talk) => ({
			...talk,
			people: talk.people.filter((id) => id !== who),
			asking: talk.asking.filter((id) => id !== who),
			invited: talk.invited.filter((one) => one.who !== who && one.by !== who)
		}))
	);
}

/** Every talk ends; everyone is back with the rest. */
export function endTalks(voice: VoiceState): VoiceState {
	return voice.talks ? withTalks(voice, []) : voice;
}
