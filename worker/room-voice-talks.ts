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
	outOfPlaces,
	type VoiceMember,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { settledScreen } from './room-screens.ts';
import { loadModeration } from './room-voice-moderation.ts';
import { serial } from './room-voice-queue.ts';
import { speakersOf } from './room-voice-roster.ts';

const VOICE_KEY = 'voice';

/** Everyone who may be in a talk: not those the Storyteller took out of the call. */
function present(mod: VoiceModeration | undefined, roster: VoiceMember[]): VoiceMember[] {
	return roster.filter((member) => !isRemoved(mod, member.memberId));
}

/** What `sender` asked of private talks, saved; `undefined` when it changed nothing. */
export async function talkMessage(
	ctx: DurableObjectState,
	roster: VoiceMember[],
	sender: string,
	message: TalkClientMessage
): Promise<VoiceState | undefined> {
	const voice = await ctx.storage.get<VoiceState>(VOICE_KEY);
	const mod = await loadModeration(ctx);
	if (!voice || isRemoved(mod, sender)) return undefined;
	const at = { id: `talk-${crypto.randomUUID().slice(0, 8)}`, now: Date.now() };
	const applied = applyTalk(voice, present(mod, roster), sender, message, at);
	if (applied === voice) return undefined;
	const next = settledScreen(applied, roster, mod);
	await ctx.storage.put(VOICE_KEY, next);
	return next;
}

async function savedOutOfPlaces(
	ctx: DurableObjectState,
	voice: VoiceState,
	gone: (who: string) => boolean
): Promise<VoiceState> {
	const next = outOfPlaces(voice, gone);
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

/**
 * `voice` with whoever may no longer be in a talk out of it, and a shared screen stopped where
 * it may not go on; saved when that changes it.
 */
export async function settledTalks(
	ctx: DurableObjectState,
	roster: VoiceMember[],
	voice: VoiceState
): Promise<VoiceState> {
	if (!voice.talks && !voice.screen) return voice;
	const mod = await loadModeration(ctx);
	const talks = voice.talks ? settleTalks(voice, present(mod, roster)) : voice;
	const next = settledScreen(talks, roster, mod);
	if (next !== voice) await ctx.storage.put(VOICE_KEY, next);
	return next;
}
