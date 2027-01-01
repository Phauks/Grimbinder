/**
 * The private talk this device is in, and the talks it may know of, read from what the room told
 * it (core/sync/room-voice-talks.ts): the players' own talks, and the Storyteller's word with
 * a player (`voice-call`), which looks the same but only the Storyteller ends.
 */
import { STORYTELLER, type VoiceView } from '#lib/core/sync/room-voice.ts';

export interface TalkNow {
	/** The others in it, by speaker id. */
	others: readonly string[];
	/** This device may leave it and invite people: a players' talk, not the Storyteller's word. */
	own: boolean;
	/** This device only watches it, as a spectator. */
	watches?: true;
	/** It goes where the player it follows does, so it can't stop watching by itself. */
	along?: true;
	/** The spectators watching it, by speaker id. */
	watchers: readonly string[];
}

/** The talk this device is in now, as `you`; none while it waits for an answer. */
export function talkNow(view: VoiceView | undefined, you: string | undefined): TalkNow | undefined {
	const others = (ids: readonly string[]) => ids.filter((id) => id !== you);
	if (view?.called)
		return { others: [STORYTELLER, ...others(view.call ?? [])], own: false, watchers: [] };
	const watched = watchedTalk(view);
	if (watched)
		return {
			others: watched.people,
			own: false,
			watches: true,
			...(view?.talks?.along && { along: true }),
			watchers: watched.watching ?? []
		};
	const mine = view?.talks?.mine;
	return mine?.since === undefined
		? undefined
		: { others: others(mine.people), own: true, watchers: mine.watching ?? [] };
}

/** The talk this device watches as a spectator. */
export function watchedTalk(view: VoiceView | undefined) {
	const id = view?.talks?.watching;
	return id === undefined ? undefined : view?.talks?.others?.find((talk) => talk.id === id);
}

/** The talk `who` is in that this device was told of, other than its own. */
export function talkOfOther(view: VoiceView | undefined, who: string | undefined) {
	return who === undefined
		? undefined
		: view?.talks?.others?.find((talk) => talk.people.includes(who));
}

/** What the invite card shows first: an invitation, then someone asking in, then a wait. */
export type TalkAsk =
	| ({ kind: 'invited'; talk: string; by: string; people: readonly string[] } & Watched)
	| ({ kind: 'asking'; who: string } & Watched)
	| ({ kind: 'waiting'; who: readonly string[] } & Watched);

/** Who watches it or comes along to, told before anyone joins. */
interface Watched {
	watching: readonly string[];
}

export function talkAsk(view: VoiceView | undefined): TalkAsk | undefined {
	const talks = view?.talks;
	const invite = talks?.invites?.[0];
	if (invite) {
		const { id, by, people, watching = [] } = invite;
		return { kind: 'invited', talk: id, by, people, watching };
	}
	const { mine } = talks ?? {};
	const watching = mine?.coming ?? [];
	if (mine?.asking.length) return { kind: 'asking', who: mine.asking[0], watching };
	if (mine?.invited.length) return { kind: 'waiting', who: mine.invited, watching };
	const asked = talks?.others?.find((talk) => talks.asked?.includes(talk.id));
	return asked && { kind: 'waiting', who: asked.people, watching: asked.watching ?? [] };
}
