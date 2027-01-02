/**
 * Sharing a screen in the call (Trevor, 2026-12-23: "Build functionality so ppl can share
 * screens"). Whoever runs the room allows it, off until they do, with voice and video on or not.
 * One person shares at a time, and their screen goes to the people the game lets see or hear them
 * now, by the same rules as a quick emoji (room-voice.ts), so none reaches the table at night or
 * from a private talk. It stays where it began: once its owner is anywhere else, it stops rather
 * than reach other people.
 */
import { mayBeNoticed, notices } from './room-reactions.ts';
import { talkOf } from './room-voice-talk-state.ts';
import { voiceFor } from './room-voice-towns.ts';
import {
	nothingOn,
	roomOf,
	isStoryteller,
	unseenHere,
	whileOn,
	type VoiceMember,
	type VoiceState
} from './room-voice.ts';

/** Whether `who` may share their screen now, or go on sharing it. */
export function mayShareScreen(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string
): boolean {
	const may = voice.screens === true && !unseenHere(members, who, who);
	return may && mayBeNoticed(voiceFor(voice, members, who), members, who);
}

/** Whose shared screen `listener` sees now, themselves included; none when nobody's. */
export function screenOf(
	voice: VoiceState,
	members: readonly VoiceMember[],
	listener: string
): string | undefined {
	const { screen } = voice;
	if (!screen || !mayShareScreen(voice, members, screen)) return undefined;
	if (unseenHere(members, listener, screen)) return undefined;
	return notices(voice, members, listener, screen) ? screen : undefined;
}

/** The room lets people share screens, also with nothing else on, or stops them all; `undefined` is nothing on. */
export function allowScreens(voice: VoiceState | undefined, on: boolean): VoiceState | undefined {
	const next = voice ? { ...voice } : nothingOn();
	if (on) return { ...next, screens: true };
	delete next.screens;
	return whileOn(withoutScreen(next));
}

/** `who` shares their screen; `undefined` when they may not, or someone else's is shared. */
export function startScreen(
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string
): VoiceState | undefined {
	if (!mayShareScreen(voice, members, who)) return undefined;
	const { screen } = settleScreen(voice, members);
	if (screen && screen !== who) return undefined;
	return { ...voice, screen: who, screenAt: placeOf(voice, members, who) };
}

/**
 * Where `who` is among the others: by day or night, their room, the private talk they are in, the
 * people the Storyteller talks with if they are one, and where the game itself has them.
 */
function placeOf(whole: VoiceState, members: readonly VoiceMember[], who: string): string {
	const voice = voiceFor(whole, members, who);
	const called = isStoryteller(who) || voice.call?.includes(who) ? voice.call : undefined;
	const place = members.find((member) => member.memberId === who)?.place;
	return JSON.stringify([
		voice.phase,
		roomOf(voice, who),
		talkOf(voice, who)?.id ?? null,
		called?.toSorted() ?? null,
		place ?? null
	]);
}

/** `voice` with the shared screen stopped once its owner may not share, or has moved. */
export function settleScreen(voice: VoiceState, members: readonly VoiceMember[]): VoiceState {
	const { screen } = voice;
	if (!screen) return voice;
	const stays =
		mayShareScreen(voice, members, screen) && placeOf(voice, members, screen) === voice.screenAt;
	return stays ? voice : withoutScreen(voice);
}

function withoutScreen(voice: VoiceState): VoiceState {
	const next = { ...voice };
	delete next.screen;
	delete next.screenAt;
	return next;
}

/** `who` no longer shares; the same state when they weren't. */
export function stopScreen(voice: VoiceState, who: string): VoiceState {
	return voice.screen === who ? withoutScreen(voice) : voice;
}
