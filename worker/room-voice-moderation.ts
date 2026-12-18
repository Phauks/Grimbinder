/**
 * The Storyteller's moderation of a room's call (see src/lib/core/sync/room-voice-moderation.ts).
 * The room keeps it under its own storage key beside the voice state, tells each voice device
 * its part, and filters what it asks the SFU for (room-voice.ts `syncOne`).
 */
import {
	applyModeration,
	isRemoved,
	moderationView,
	newModeration,
	type ModerationClientMessage,
	type ModerationServerMessage,
	type VoiceModeration
} from '../src/lib/core/sync/room-voice-moderation.ts';
import type { VoiceMember } from '../src/lib/core/sync/room-voice.ts';
import { sendText } from './room-sockets.ts';

export const MODERATION_KEY = 'voice-moderation';

/** A device in the voice room, by speaker id. */
interface VoiceSocket {
	ws: WebSocket;
	speaker: string;
}

export function loadModeration(ctx: DurableObjectState): Promise<VoiceModeration | undefined> {
	return ctx.storage.get<VoiceModeration>(MODERATION_KEY);
}

/** Tells each of `sockets` what it may know of the moderation. */
export function tellModeration(
	mod: VoiceModeration | undefined,
	roster: readonly VoiceMember[],
	sockets: readonly VoiceSocket[]
): void {
	for (const { ws, speaker } of sockets) {
		const message: ModerationServerMessage = {
			type: 'voice-moderation',
			view: moderationView(mod, roster, speaker)
		};
		sendText(ws, JSON.stringify(message));
	}
}

/** What the room does after a change: drop a removed person's call, then re-sync everyone. */
export interface ModerationEffects {
	drop(speaker: string): Promise<void>;
	resync(): Promise<void>;
}

/** A moderation message from `sender`: applied, told, and enforced on the SFU. */
export async function moderationMessage(
	ctx: DurableObjectState,
	roster: readonly VoiceMember[],
	sockets: readonly VoiceSocket[],
	sender: string,
	message: ModerationClientMessage,
	effects: ModerationEffects
): Promise<void> {
	const before = (await loadModeration(ctx)) ?? newModeration();
	const next = applyModeration(before, roster, sender, message, Date.now());
	if (next === before) return;
	await ctx.storage.put(MODERATION_KEY, next);
	tellModeration(next, roster, sockets);
	// Someone taken out of the call loses their SFU session, so nothing reaches them either.
	if (message.type === 'voice-moderate' && message.action === 'remove' && message.on) {
		if (!isRemoved(before, message.member)) await effects.drop(message.member);
	}
	await effects.resync();
}
