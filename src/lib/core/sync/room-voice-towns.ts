/**
 * The call of a room with several towns (plan M246, room-game-towns.ts): one call, in which each
 * town hears itself. A town has a day or night, places to talk and private talks of its own; what
 * the Storyteller turns on or off is the whole call's. Someone who goes to another town stays in
 * the call and hears that one instead.
 *
 * As with the room, the first town's part is in `VoiceState` itself and the others' beside it.
 * `voiceIn` is the call as one town has it, which the rules of a call read as any other.
 */
import type { VoiceMember, VoiceState } from './room-voice.ts';

/** What of the call is each town's own. */
const OWN = [
	'phase',
	'rooms',
	'at',
	'call',
	'talks',
	'apart',
	'cleared',
	'silentSeats',
	'movementLocked',
	'storytellerListens'
] as const satisfies (keyof VoiceState)[];

export type TownVoice = Pick<VoiceState, (typeof OWN)[number]>;

/** What the room keeps of it. */
export interface VoiceTowns {
	/** Each town's own part past the first's, in order. */
	towns?: TownVoice[];
	/** The town each Storyteller has open, past the first, by speaker id. */
	openTowns?: Record<string, number>;
	/** The town this is the call as heard in (`voiceIn`); never stored. */
	heardIn?: number;
}

function own(voice: VoiceState): TownVoice {
	const mine = OWN.flatMap((key) => (voice[key] === undefined ? [] : [[key, voice[key]]]));
	return Object.fromEntries(mine) as TownVoice;
}

function shared(voice: VoiceState): Partial<VoiceState> {
	const rest: Partial<VoiceState> = { ...voice };
	for (const key of OWN) delete rest[key];
	delete rest.towns;
	delete rest.heardIn;
	return rest;
}

/** The call as `town` has it; as it is in a room with one game, or when it is one town's already. */
export function voiceIn(voice: VoiceState, town: number): VoiceState {
	if (!voice.towns) return voice;
	const mine = town ? (voice.towns[town - 1] ?? newTown(voice)) : own(voice);
	return { ...shared(voice), ...mine, heardIn: town };
}

/** The call with what was made of it in `town` (`voiceIn`). */
export function withVoiceIn(voice: VoiceState, town: number, heard: VoiceState): VoiceState {
	if (!voice.towns) return heard;
	return {
		...shared(heard),
		...(town ? own(voice) : own(heard)),
		towns: voice.towns.map((was, i) => (i === town - 1 ? own(heard) : was))
	};
}

/** A town nobody did anything in yet: by day, with the first one's places. */
const newTown = ({ rooms }: VoiceState): TownVoice => ({ phase: 'day', rooms, at: {} });

/** The town `who` is in, for the call; undefined where there are none. */
const townOfSpeaker = (
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string
): number | undefined =>
	voice.towns || voice.heardIn !== undefined
		? (members.find((m) => m.memberId === who)?.place ?? voice.openTowns?.[who] ?? 0)
		: undefined;

/** Whether these two are in different towns, so neither hears the other whatever happens. */
export const inOtherTowns = (
	voice: VoiceState,
	members: readonly VoiceMember[],
	a: string,
	b: string
): boolean => townOfSpeaker(voice, members, a) !== townOfSpeaker(voice, members, b);

/** The call as the town `who` is in has it. */
export const voiceFor = (
	voice: VoiceState,
	members: readonly VoiceMember[],
	who: string
): VoiceState => voiceIn(voice, townOfSpeaker(voice, members, who) ?? 0);

/** `change` made in every town's call; the same one when it changed none. */
export async function inEachCall(
	voice: VoiceState,
	change: (heard: VoiceState, town: number) => VoiceState | Promise<VoiceState>
): Promise<VoiceState> {
	if (!voice.towns) return change(voice, 0);
	let now = voice;
	for (let town = 0; town <= voice.towns.length; town++) {
		const heard = voiceIn(now, town);
		const next = await change(heard, town);
		if (next !== heard) now = withVoiceIn(now, town, next);
	}
	return now;
}

/**
 * The call after the room's towns, its people or what a Storyteller has open changed: a part for
 * each of its `count` towns, and nobody left in the places of one they are no longer in.
 */
export function followTowns(
	voice: VoiceState,
	members: readonly VoiceMember[],
	count: number,
	open: Record<string, number>
): VoiceState {
	if (count < 2) {
		if (!voice.towns) return voice;
		const first = { ...voiceIn(voice, 0) };
		delete first.openTowns;
		delete first.heardIn;
		return first;
	}
	const before = voice.towns ?? [];
	const towns = Array.from({ length: count - 1 }, (_, i) => before[i] ?? newTown(voice));
	const openTowns = Object.fromEntries(Object.entries(open).filter(([, town]) => town > 0));
	let next: VoiceState = { ...voice, towns, openTowns };
	for (let town = 0; town < count; town++) {
		const heard = voiceIn(next, town);
		const gone = (who: string) => townOfSpeaker(next, members, who) !== town;
		const kept = withoutThose(heard, gone);
		if (kept !== heard) next = withVoiceIn(next, town, kept);
	}
	return JSON.stringify(next) === JSON.stringify(voice) ? voice : next;
}

/** `voice` with those `gone` says are in none of its places, nor called by the Storyteller. */
function withoutThose(voice: VoiceState, gone: (who: string) => boolean): VoiceState {
	const at = Object.entries(voice.at).filter(([who]) => !gone(who));
	const call = voice.call?.filter((who) => !gone(who));
	if (at.length === Object.keys(voice.at).length && call?.length === voice.call?.length)
		return voice;
	return { ...voice, at: Object.fromEntries(at), call: call?.length ? call : undefined };
}
