/** The room as each device in it may see it, sent to them all (public-projection.ts builds each). */
import { hostView, playerView, townView, type RoomState } from '../src/lib/core/sync/room.ts';
import { presentMembers, sendText, type Attachment } from './room-sockets.ts';

/** Sends every device in the room its own view of it. */
export function tellViewsOf(ctx: DurableObjectState, room: RoomState): void {
	const present = presentMembers(ctx);
	const host = JSON.stringify(hostView(room, present));
	const town = JSON.stringify(townView(room));
	for (const socket of ctx.getWebSockets()) {
		const who = socket.deserializeAttachment() as Attachment | null;
		if (who?.role === 'host') sendText(socket, host);
		else if (who?.role === 'town' || who?.role === 'admin') sendText(socket, town);
		else if (who?.role === 'player')
			sendText(socket, JSON.stringify(playerView(room, who.memberId, present)));
	}
}

/** Sends each phone its view again, without storing anything: who is here has changed. */
export function tellPlayers(ctx: DurableObjectState, room: RoomState, going: WebSocket): void {
	const present = presentMembers(ctx, going);
	for (const socket of ctx.getWebSockets()) {
		const who = socket.deserializeAttachment() as Attachment | null;
		if (who?.role === 'player' && socket !== going)
			sendText(socket, JSON.stringify(playerView(room, who.memberId, present)));
	}
}
