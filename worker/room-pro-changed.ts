/** What follows when a room's game gains or loses Pro (room-pro.ts), feature by feature. */
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { voiceRosterChanged, type VoiceHost } from './room-voice.ts';

/**
 * The game has Pro now (`on`), or its ten minutes are over: every device is told, and the call
 * sends enlarged faces in HD or stops. A feature that must stop with Pro stops here.
 */
export async function proChanged(host: VoiceHost, room: RoomState, on: boolean): Promise<void> {
	console.log('room pro', on ? 'on' : 'off');
	await voiceRosterChanged(host, room);
}
