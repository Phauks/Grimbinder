/**
 * The Storyteller's moderation of a room's call (see src/lib/core/sync/room-voice-moderation.ts).
 * The room keeps it under its own storage key beside the voice state, tells each voice device
 * its part, and filters what it asks the SFU for (room-voice.ts `syncOne`).
 */
import {
	afterCall,
	applyModeration,
	isRemoved,
	moderationNow,
	moderationView,
	newModeration,
	newScreenOf,
	type ModerationClientMessage,
	type ModerationServerMessage,
	type VoiceModeration
} from '../src/lib/core/sync/room-voice-moderation.ts';
import { everyTown, severalTowns } from '../src/lib/core/sync/room-game-towns.ts';
import { nominationVoteHostView } from '../src/lib/core/sync/room-nomination-vote.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { rosterOf, seatsOf, speakersOf } from './room-voice-roster.ts';
import { callTowns, speakerTown } from './room-voice-towns.ts';
import { sendText } from './room-sockets.ts';

const MODERATION_KEY = 'voice-moderation';

/** A device in the voice room, by speaker id. */
interface VoiceSocket {
	ws: WebSocket;
	speaker: string;
}

export function loadModeration(ctx: DurableObjectState): Promise<VoiceModeration | undefined> {
	return ctx.storage.get<VoiceModeration>(MODERATION_KEY);
}

/** The moderation as it holds in the room now, with any open nomination. */
export async function moderationIn(ctx: DurableObjectState, room: RoomState) {
	return moderationOf(await loadModeration(ctx), room);
}

const moderationOf = (mod: VoiceModeration | undefined, room: RoomState) =>
	severalTowns(room) && room.seenFrom === undefined
		? moderationAcross(everyTown(room).map((seen) => ({ seen, now: inThisTown(mod, seen) })))
		: inThisTown(mod, room);

const inThisTown = (mod: VoiceModeration | undefined, room: RoomState) =>
	moderationNow(mod, nominationVoteHostView(room), seatsOf(room));

/** For the whole call: a nomination in one town silences nobody in another. */
function moderationAcross(
	towns: { seen: RoomState; now: ReturnType<typeof moderationNow> }[]
): ReturnType<typeof moderationNow> {
	const [{ now: first }] = towns;
	if (!first || towns.every(({ now }) => !now?.heard)) return first;
	const heard = towns.flatMap(({ seen, now }) => now?.heard ?? speakersOf(seen));
	return { ...first, heard: [...new Set(heard)] };
}

/** The call went off: what was done to people in it is forgotten. */
export async function forgetModeration(ctx: DurableObjectState): Promise<void> {
	const kept = afterCall(await loadModeration(ctx));
	if (kept) await ctx.storage.put(MODERATION_KEY, kept);
	else await ctx.storage.delete(MODERATION_KEY);
}

/** `who` begins to share a screen: one the Storyteller let stand before says nothing of it. */
export async function screenStarted(ctx: DurableObjectState, who: string): Promise<void> {
	const mod = await loadModeration(ctx);
	const next = mod && newScreenOf(mod, who);
	if (next !== mod) await ctx.storage.put(MODERATION_KEY, next);
}

/** Tells each of `sockets` what it may know of the moderation. */
export async function tellModeration(
	ctx: DurableObjectState,
	room: RoomState,
	sockets: readonly VoiceSocket[]
): Promise<void> {
	const mod = await loadModeration(ctx);
	const towns = callTowns(room).map((at) => ({ ...at, mod: moderationOf(mod, at.room) }));
	for (const { ws, speaker } of sockets) {
		const { mod, roster } = towns[speakerTown(ctx, room, speaker)];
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
	room: RoomState,
	sockets: readonly VoiceSocket[],
	sender: string,
	message: ModerationClientMessage,
	effects: ModerationEffects
): Promise<void> {
	const before = (await loadModeration(ctx)) ?? newModeration();
	const next = applyModeration(before, rosterOf(room), sender, message, Date.now());
	if (next === before) return;
	await ctx.storage.put(MODERATION_KEY, next);
	await tellModeration(ctx, room, sockets);
	// Someone taken out of the call loses their SFU session, so nothing reaches them either.
	if (message.type === 'voice-moderate' && message.action === 'remove' && message.on) {
		if (!isRemoved(before, message.member)) await effects.drop(message.member);
	}
	await effects.resync();
}
