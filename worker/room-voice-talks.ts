/**
 * Private talks in a room's call (see src/lib/core/sync/room-voice-talks.ts): the room keeps
 * them in its voice state, so the SFU step that follows any change already sends each phone only
 * the people it talks with.
 */
import { isRemoved, type VoiceModeration } from '../src/lib/core/sync/room-voice-moderation.ts';
import {
	applyTalk,
	settleTalks,
	type TalkClientMessage
} from '../src/lib/core/sync/room-voice-talks.ts';
import {
	isCo,
	isStoryteller,
	outOfPlaces,
	roomAlong,
	type VoiceMember,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';
import { inEachCall, voiceIn, withVoiceIn } from '../src/lib/core/sync/room-voice-towns.ts';
import { blockedEither, type Asked } from './room-follow.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { settledScreen } from './room-screens.ts';
import { loadModeration } from './room-voice-moderation.ts';
import { serial } from './room-voice-queue.ts';
import type { CallTown } from './room-voice-towns.ts';
import { speakersOf } from './room-voice-roster.ts';

const VOICE_KEY = 'voice';

/** Everyone who may be in a talk: not those the Storyteller took out of the call. */
function present(mod: VoiceModeration | undefined, roster: VoiceMember[]): VoiceMember[] {
	return roster.filter((member) => !isRemoved(mod, member.memberId));
}

/** `voice` with whom each follower isn't taken along to, for a block between the two. */
async function keptApart(
	live: Asked,
	voice: VoiceState,
	members: readonly VoiceMember[]
): Promise<VoiceState> {
	const { apart: _was, ...rest } = voice;
	void _was;
	const followers = members.filter((member) => member.along !== undefined);
	if (!followers.length || !voice.talks) return voice.apart ? rest : voice;
	const people = [
		...new Set(
			voice.talks.flatMap((talk) => [
				...talk.people,
				...talk.invited.map((one) => one.who),
				...talk.asking
			])
		)
	].filter((id) => !isStoryteller(id));
	const apart: [string, string[]][] = await Promise.all(
		followers.map(async ({ memberId }) => {
			const blocked = await Promise.all(people.map((id) => blockedEither(live, memberId, id)));
			return [memberId, people.filter((_, i) => blocked[i])] as [string, string[]];
		})
	);
	const some = apart.filter(([, ids]) => ids.length);
	return some.length ? { ...rest, apart: Object.fromEntries(some) } : rest;
}

/** Whether anyone follows a player who takes them along, into a talk or a room. */
export const anyoneAlong = (roster: readonly VoiceMember[]): boolean =>
	roster.some(({ along, alongRooms }) => along !== undefined || alongRooms !== undefined);

/**
 * `voice` with who goes along into the room their player is in now: nobody whom someone there
 * blocked, or who blocked one of them, and the room keeps no word of that.
 */
async function clearedRooms(
	live: Asked,
	voice: VoiceState,
	members: readonly VoiceMember[]
): Promise<VoiceState> {
	const asked = await Promise.all(
		members.map(async ({ memberId }) => {
			const room = roomAlong(voice, members, memberId);
			if (!room) return [];
			const blocked = await Promise.all(room.people.map((id) => blockedEither(live, memberId, id)));
			return blocked.includes(true) ? [] : [[memberId, room.people] as const];
		})
	);
	const cleared = Object.fromEntries(asked.flat());
	if (JSON.stringify(cleared) === JSON.stringify(voice.cleared ?? {})) return voice;
	const { cleared: _was, ...rest } = voice;
	void _was;
	return Object.keys(cleared).length ? { ...rest, cleared } : rest;
}

/**
 * `voice` with whoever may no longer be in a talk out of it, everyone who follows a player where
 * that player went, and a shared screen stopped where it may not go on.
 */
async function settled(
	live: Asked,
	roster: VoiceMember[],
	voice: VoiceState,
	mod: VoiceModeration | undefined
): Promise<VoiceState> {
	const members = present(mod, roster);
	const talks = voice.talks ? settleTalks(await keptApart(live, voice, members), members) : voice;
	const cleared = await clearedRooms(live, talks, members);
	// One shared in another town is none of this one's.
	const { screen } = voice;
	const elsewhere = !!screen && !isHere(voice, roster, screen);
	return elsewhere ? cleared : settledScreen(cleared, roster, mod);
}

/** What `sender` asked of private talks, saved; `undefined` when it changed nothing. */
export async function talkMessage(
	live: Asked,
	{ town, roster }: Pick<CallTown, 'town' | 'roster'>,
	sender: string,
	message: TalkClientMessage
): Promise<VoiceState | undefined> {
	const { ctx } = live;
	const whole = await ctx.storage.get<VoiceState>(VOICE_KEY);
	const mod = await loadModeration(ctx);
	if (!whole || isRemoved(mod, sender)) return undefined;
	const voice = voiceIn(whole, town);
	const at = { id: `talk-${crypto.randomUUID().slice(0, 8)}`, now: Date.now() };
	const members = present(mod, roster);
	const applied = applyTalk(voice, members, sender, message, at);
	if (applied === voice) return undefined;
	const next = withVoiceIn(whole, town, await settled(live, roster, applied, mod));
	await ctx.storage.put(VOICE_KEY, next);
	return next;
}

async function savedOutOfPlaces(
	ctx: DurableObjectState,
	voice: VoiceState,
	gone: (who: string) => boolean
): Promise<VoiceState> {
	const next = await inEachCall(voice, (heard) => outOfPlaces(heard, gone));
	if (next !== voice) await ctx.storage.put(VOICE_KEY, next);
	return next;
}

/** `voice` without the Storytellers who no longer run the room with others. */
export const withoutGoneStorytellers = (
	ctx: DurableObjectState,
	room: RoomState,
	voice: VoiceState
): Promise<VoiceState> => {
	const here = speakersOf(room);
	return savedOutOfPlaces(ctx, voice, (who) => isCo(who) && !here.includes(who));
};

/** These Storytellers are in Town: one leaves, and the next speaks as the first now. */
export function storytellersToTown(ctx: DurableObjectState, who: string[]): Promise<void> {
	return serial(ctx, async () => {
		const voice = await ctx.storage.get<VoiceState>(VOICE_KEY);
		if (voice) await savedOutOfPlaces(ctx, voice, (one) => who.includes(one));
	});
}

/** Whether `who` is in the town `voice` is heard in. */
const isHere = (voice: VoiceState, roster: readonly VoiceMember[], who: string): boolean =>
	voice.heardIn === undefined ||
	(isStoryteller(who)
		? (voice.openTowns?.[who] ?? 0) === voice.heardIn
		: roster.some((m) => m.memberId === who));

/** `voice` once all who are apart in it are where they may be (`settled`); saved when that changes it. */
export async function settledTalks(
	live: Asked,
	roster: VoiceMember[],
	voice: VoiceState
): Promise<VoiceState> {
	const apart = voice.talks ?? voice.cleared ?? voice.towns;
	if (!apart && !voice.screen && !anyoneAlong(roster)) return voice;
	const { ctx } = live;
	const mod = await loadModeration(ctx);
	const next = await inEachCall(voice, (heard, town) => {
		const here = voice.towns ? roster.filter(({ place }) => place === town) : roster;
		return settled(live, here, heard, mod);
	});
	if (next !== voice) await ctx.storage.put(VOICE_KEY, next);
	return next;
}
