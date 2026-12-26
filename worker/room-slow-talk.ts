/** How the people of a slow game talk (plan M198): by text, so its room has no call. */
import { newVoiceState } from '../src/lib/core/sync/room-voice.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { setVoice, type VoiceHost } from './room-voice.ts';

/** A slow game comes to the table: a call ends, and chat is on. */
export async function talkByText(host: VoiceHost, before: RoomState, room: RoomState) {
	if (before.public?.slow && before.gameId === room.gameId) return;
	await setVoice(host, room, { ...newVoiceState(), noVoice: true, noVideo: true });
}
