/**
 * Raising a hand in the call to ask to speak (Trevor, 2026-12-22, picked "Raise a hand" from
 * the Discord ideas): the room keeps who has one up in the order they went up, so the table
 * talks in turn. Nothing to do with a vote's raised hand (nominations).
 *
 * Anyone in the room raises and lowers their own; whoever runs the call lowers anyone's.
 */
import {
	apart,
	hasMedia,
	roomOf,
	STORYTELLER,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';

const isIn = (members: readonly VoiceMember[], who: string) =>
	members.some((member) => member.memberId === who);

/**
 * `voice` with `who`'s hand up or down, last in line when it goes up; the same object when
 * nothing changes. Hands of people who left the room go with it. The one who runs the call has
 * the floor already, so has no hand to raise, and there is none to raise with no call.
 */
export function setHand(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string,
	up: boolean
): VoiceState {
	const hands = voice.hands ?? [];
	if (hands.includes(who) === up) return voice;
	if (up && (!hasMedia(voice) || !isIn(members, who))) return voice;
	const others = hands.filter((id) => id !== who && isIn(members, id));
	const next = up ? [...others, who] : others;
	return { ...voice, hands: next.length ? next : undefined };
}

/**
 * The hands `viewer` sees up, first in line first. By day everyone sees those of the people in
 * the same place as them; at night, with eyes closed, a player sees only their own. The
 * Storyteller sees them all. A private talk changes nothing here, so no hand tells who is in one.
 */
export function handsSeenBy(
	voice: VoiceState,
	members: readonly VoiceMember[],
	viewer: string
): string[] {
	const up = (voice.hands ?? []).filter((id) => isIn(members, id));
	if (viewer === STORYTELLER) return up;
	return up.filter(
		(id) =>
			id === viewer ||
			(voice.phase === 'day' &&
				roomOf(voice, id) === roomOf(voice, viewer) &&
				!apart(members, id, viewer))
	);
}
