/**
 * A player's message to the Storyteller, from their device (room-messages.ts holds the rules).
 * Kept apart from room.ts so each stays a readable size.
 */
import { signMessage } from '../src/lib/core/sync/room-messages.ts';
import { sendMessage, type ClientMessage, type RoomState } from '../src/lib/core/sync/room.ts';
import { keepsPrivateChat } from '../src/lib/core/sync/slow-chat.ts';
import { socketAccount } from './room-accounts.ts';
import { noteWriter } from './room-chat-accounts.ts';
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
	const id = crypto.randomUUID();
	const next = (await writesSuspended(host, ws))
		? room
		: sendMessage(room, memberId, text, Date.now(), id, consult, replyTo);
	const delivered = next !== room;
	const account = socketAccount(host.ctx, ws);
	if (delivered) await host.save(signMessage(next, id, account));
	if (delivered && account && keepsPrivateChat(next))
		host.ctx.waitUntil(noteWriter(host.ctx, host.env, account));
	send(ws, { type: 'message-delivered', delivered });
}
