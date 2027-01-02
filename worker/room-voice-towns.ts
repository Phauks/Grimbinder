/**
 * The call of a room with several towns (src/lib/core/sync/room-voice-towns.ts), as the modules
 * that act for one person in it need it: the town they are in, alone.
 */
import { inTown, severalTowns, townCount, townOf } from '../src/lib/core/sync/room-game-towns.ts';
import { followTowns, voiceIn } from '../src/lib/core/sync/room-voice-towns.ts';
import {
	isStoryteller,
	type VoiceMember,
	type VoiceState
} from '../src/lib/core/sync/room-voice.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import type { Attachment } from './room-sockets.ts';
import { rosterOf } from './room-voice-roster.ts';
import { speakerOf } from './room-voice-sockets.ts';
import { wholeContext } from './town-context.ts';

/** The town each Storyteller here has open, by speaker id. */
function openTowns(ctx: DurableObjectState): Record<string, number> {
	return Object.fromEntries(
		wholeContext(ctx)
			.getWebSockets()
			.flatMap((ws) => {
				const who = ws.deserializeAttachment() as Attachment | null;
				return who?.role === 'host' ? [[speakerOf(who), who.inTown ?? 0] as const] : [];
			})
	);
}

/** The town `speaker` is in, or has open; for a Storyteller not here now, the last one in `voice`. */
export function speakerTown(
	ctx: DurableObjectState,
	room: RoomState,
	speaker: string,
	voice?: VoiceState
): number {
	if (!severalTowns(room)) return 0;
	if (!isStoryteller(speaker)) return townOf(room, speaker);
	return openTowns(ctx)[speaker] ?? voice?.openTowns?.[speaker] ?? 0;
}

/** The room and its people, as one town has them. */
export interface CallTown {
	town: number;
	room: RoomState;
	roster: VoiceMember[];
}

export function callTown(room: RoomState, town: number): CallTown {
	const seen = inTown(room, town);
	return { town, room: seen, roster: rosterOf(seen) };
}

/** Each town of the room's call; one in a room with one game. */
export const callTowns = (room: RoomState): CallTown[] =>
	Array.from({ length: townCount(room) }, (_, town) => callTown(room, town));

/** The call once it has a part for each town the room has now (`followTowns`). */
export const withTownsOf = (
	ctx: DurableObjectState,
	room: RoomState,
	voice: VoiceState
): VoiceState =>
	followTowns(voice, rosterOf(room), townCount(room), { ...voice.openTowns, ...openTowns(ctx) });

/** The call as `town` has it, if there is one. */
export const heardIn = <T extends VoiceState | undefined>(voice: T, town: number): T =>
	(voice && voiceIn(voice, town)) as T;
