/**
 * The room before a game (core/sync/room-lobby.ts), as its devices reach it: the host's device
 * opens it and says who its Storyteller is; a phone in it becomes the Storyteller, and takes the
 * room's host key as a Room transfer does (room-transfer.ts). Kept apart from room.ts so each
 * stays a readable size.
 */
import {
	becomeStoryteller,
	declineStoryteller,
	lobbyHostMessage,
	type ClientMessage,
	type LobbyHostMessage,
	type LobbyPlayerMessage,
	type RoomState
} from '../src/lib/core/sync/room.ts';
import { closeSocket, presentMembers, send, type Attachment } from './room-sockets.ts';
import type { TransferRoom } from './room-transfer.ts';

export function isLobbyMessage(
	message: ClientMessage
): message is LobbyHostMessage | LobbyPlayerMessage {
	return message.type.startsWith('lobby');
}

/** A lobby message from the host's device, or a phone in the room (`who`). */
export async function lobbyMessage(
	host: Pick<TransferRoom, 'ctx' | 'save'>,
	ws: WebSocket,
	who: Attachment,
	message: LobbyHostMessage | LobbyPlayerMessage,
	room: RoomState
): Promise<void> {
	if (message.type === 'lobby-become' || message.type === 'lobby-decline') {
		if (who.role !== 'player') return;
		if (message.type === 'lobby-become')
			return become(host, ws, who.memberId, message.keyHash, room);
		const next = declineStoryteller(room, who.memberId);
		return next === room ? undefined : host.save(next);
	}
	if (who.role !== 'host') return;
	const next = lobbyHostMessage(room, message, presentMembers(host.ctx));
	if (next === room) return;
	// The game was put away: a phone joining now is sent nothing of it.
	if (room.gameId && !next.gameId) await host.ctx.storage.delete(['script', 'reveal', 'grimoire']);
	await host.save(next);
}

/** The phone's new key takes the room; the old host's device is let go, and stays as a person. */
async function become(
	host: Pick<TransferRoom, 'ctx' | 'save'>,
	ws: WebSocket,
	memberId: string,
	keyHash: unknown,
	room: RoomState
): Promise<void> {
	const next = becomeStoryteller(room, memberId, keyHash);
	if (!next) return send(ws, { type: 'lobby-yours', yours: false });
	for (const socket of host.ctx.getWebSockets()) {
		const to = socket.deserializeAttachment() as Attachment | null;
		if (to?.role !== 'host') continue;
		send(socket, { type: 'handed-over', lobby: true });
		closeSocket(socket, 4409, 'Room transferred');
	}
	await host.ctx.storage.delete('grimoire');
	await host.save(next);
	send(ws, { type: 'lobby-yours', yours: true });
}
