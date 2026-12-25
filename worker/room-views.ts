/** The room as each device in it may see it, sent to them all (public-projection.ts builds each). */
import {
	grimViewersOf,
	hostView,
	playerView,
	townView,
	type RoomState
} from '../src/lib/core/sync/room.ts';
import { presentMembers, sendText, sendToRoles, type Attachment } from './room-sockets.ts';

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

/** Sends the Storyteller's device its view, without storing anything. */
export function tellHost(ctx: DurableObjectState, room: RoomState, going?: WebSocket): void {
	sendToRoles(ctx, ['host'], hostView(room, presentMembers(ctx, going)));
}

/** Phones with Grim view connected now, leaving out one that is going. */
export function watchersOf(ctx: DurableObjectState, room: RoomState, going?: WebSocket): number {
	const viewers = grimViewersOf(room);
	return [...presentMembers(ctx, going)].filter((id) => viewers.includes(id)).length;
}

/** Sends the Storyteller's device how many are watching. */
export function tellWatchers(ctx: DurableObjectState, room: RoomState, going?: WebSocket): void {
	sendToRoles(ctx, ['host'], { type: 'watchers', count: watchersOf(ctx, room, going) });
}
