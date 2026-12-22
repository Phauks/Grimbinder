/**
 * Private talks in a room's call (see src/lib/core/sync/room-voice-talks.ts): the room keeps
 * them in its voice state, so the SFU step that follows any change already sends each phone only
 * the people it talks with.
 */
import { isRemoved } from '../src/lib/core/sync/room-voice-moderation.ts';
import {
	applyTalk,
	settleTalks,
	type TalkClientMessage
} from '../src/lib/core/sync/room-voice-talks.ts';
import type { VoiceMember, VoiceState } from '../src/lib/core/sync/room-voice.ts';
import { loadModeration } from './room-voice-moderation.ts';

const VOICE_KEY = 'voice';

/** Everyone who may be in a talk: not those the Storyteller took out of the call. */
async function present(ctx: DurableObjectState, roster: VoiceMember[]): Promise<VoiceMember[]> {
	const mod = await loadModeration(ctx);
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
	if (!voice || isRemoved(await loadModeration(ctx), sender)) return undefined;
	const at = { id: `talk-${crypto.randomUUID().slice(0, 8)}`, now: Date.now() };
	const next = applyTalk(voice, await present(ctx, roster), sender, message, at);
	if (next === voice) return undefined;
	await ctx.storage.put(VOICE_KEY, next);
	return next;
}

/** `voice` with whoever may no longer be in a talk out of it, saved when that changes it. */
export async function settledTalks(
	ctx: DurableObjectState,
	roster: VoiceMember[],
	voice: VoiceState
): Promise<VoiceState> {
	if (!voice.talks) return voice;
	const next = settleTalks(voice, await present(ctx, roster));
	if (next !== voice) await ctx.storage.put(VOICE_KEY, next);
	return next;
}
