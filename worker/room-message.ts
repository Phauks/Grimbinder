/**
 * A player's message to the Storyteller, from their device (room-messages.ts holds the rules).
 * Kept apart from room.ts so each stays a readable size.
 */
import { sendMessage, type ClientMessage, type RoomState } from '../src/lib/core/sync/room.ts';
import { writesSuspended } from './room-listing.ts';
import { send } from './room-sockets.ts';
import type { TransferRoom } from './room-transfer.ts';
import type { VoiceHost } from './room-voice.ts';

/**
 * Sends it on and tells the device only whether it arrived, never what it said (Trevor,
 * 2026-10-28: "no message log", but "a confirmation message that a message has been sent").
 */
export async function playerMessage(
	host: TransferRoom & VoiceHost,
	ws: WebSocket,
	room: RoomState,
	memberId: string,
	message: Extract<ClientMessage, { type: 'message' }>
): Promise<void> {
	const { text, consult, replyTo } = message;
	const next = (await writesSuspended(host, ws))
		? room
		: sendMessage(room, memberId, text, Date.now(), crypto.randomUUID(), consult, replyTo);
	const delivered = next !== room;
	if (delivered) await host.save(next);
	send(ws, { type: 'message-delivered', delivered });
}
