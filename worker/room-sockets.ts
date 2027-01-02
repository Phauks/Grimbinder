/** Sending to and closing a room's WebSockets, shared by the room and its transfers. */
import { ROOM_PING, ROOM_PONG } from '../src/lib/core/sync/room-ping.ts';
import type { RefusedReason } from '../src/lib/core/sync/room-refused.ts';
import type { ServerMessage } from '../src/lib/core/sync/room.ts';
import { wholeContext } from './town-context.ts';

/** A link's ticket, and until when it works. */
export interface MoveOffer {
	ticket: string;
	until: number;
}

/**
 * Who is on a socket. `admin`: an admin watching from Live games (plan J31). It sees the public table, the script
 * and the grimoire when the room has it, sends nothing, and is in no list or count, but
 * every other device in the room shows that an admin is watching (`tellAdminWatching`).
 */
export type Attachment =
	/** `showing`: the app is on the device's screen, so nothing is pushed to it too. */
	/** `voice`: this socket is in the room's voice call (room-voice.ts), or about to join it. */
	/** `waiting`: it is in the waiting room's call (room-waiting.ts), or the Storyteller is in it. */
	/** `looking`: the pile or bag of the open table they look through, as they last saw it. */
	/** `scripts`: it runs the open table's scripts (room-table.ts), so it is sent every hidden card. */
	/** `move`: it opened the other side of a browser and our app with a link (room-move.ts). */
	/**
	 * `id`: which of the room's Storytellers it is; `co`: not the first one, so they have a speaker id
	 * of their own in the call; `at`: what they have open (room-storytellers.ts).
	 */
	/** `inTown`: the town they have open, or the player is in, past the first (room-game-towns.ts). */
	| {
			role: 'host';
			id: string;
			co?: true;
			at?: string;
			inTown?: number;
			showing?: boolean;
			voice?: true;
			waiting?: { voice?: true; inside?: true };
			scripts?: true;
			move?: MoveOffer;
	  }
	| {
			role: 'player';
			memberId: string;
			inTown?: number;
			showing?: boolean;
			voice?: true;
			move?: MoveOffer;
			looking?: { id: string; rev: number; order: boolean };
	  }
	/**
	 * Someone waiting to be let in (room-waiting.ts): not a member, so sent nothing meant for the
	 * room. `voice`: in the waiting room's own call.
	 */
	| { role: 'waiting'; memberId: string; voice?: true }
	/** `townId`: its id in the room's list (room-towns.ts); `shape`: it draws the Storyteller's shape. */
	| { role: 'town'; townId: string; shape?: boolean }
	/** `account`: whose, to close it when they stop being an admin. */
	| { role: 'admin'; account?: string }
	/**
	 * A program on someone's own `computer` (call-host.ts): it carries the call from the time
	 * `from` on, once picked, and can send `up` Mbps, of which `near` people in it take none.
	 */
	| { role: 'call-host'; id: string; computer: string; from?: number; up?: number; near?: number }
	/** The page the game is streamed through (room-stream.ts), by its place among the call's sessions. */
	| { role: 'stream'; page: string }
	/** A device taking the room over (room-transfer.ts), by its new host key's hash; `memberId`: its place in the room, when it showed it. */
	| { role: 'claim'; keyHash: string; memberId?: string };

export function send(ws: WebSocket, message: ServerMessage): void {
	sendText(ws, JSON.stringify(message));
}

/**
 * A socket that is closing is still listed by `getWebSockets()`, and sending to it throws,
 * which cut a broadcast short: the devices after it missed the update.
 */
export function sendText(ws: WebSocket, text: string): void {
	if (ws.readyState !== WebSocket.OPEN) return;
	try {
		ws.send(text);
	} catch {
		// It closed between the check and the send; its close handler tidies up.
	}
}

/** The same message to every device here in one of these roles. */
export function sendToRoles(
	ctx: DurableObjectState,
	roles: readonly Attachment['role'][],
	message: ServerMessage
): void {
	const text = JSON.stringify(message);
	for (const socket of ctx.getWebSockets()) {
		const who = socket.deserializeAttachment() as Attachment | null;
		if (who && roles.includes(who.role)) sendText(socket, text);
	}
}

/** Closing a socket that has closed already throws too. */
export function closeSocket(ws: WebSocket, code: number, reason: string): void {
	try {
		ws.close(code, reason);
	} catch {
		// Already closed.
	}
}

/** Tells every device the room is over, and closes its sockets. */
export function closeAll(ctx: DurableObjectState, reason: string): void {
	for (const socket of ctx.getWebSockets()) {
		send(socket, { type: 'closed' });
		closeSocket(socket, 1000, reason);
	}
}

/** Turns a device away: why, for its app to act on, then the socket closes. */
export function refuse(ws: WebSocket, reason: RefusedReason, code: number, closing: string): void {
	send(ws, { type: 'refused', reason });
	closeSocket(ws, code, closing);
}

/** A socket whose room was closed or never opened. */
export const refuseNoRoom = (ws: WebSocket) => refuse(ws, 'no-room', 4404, 'No such room');

/** The other side of a browser and our app, once its person went on in the one they opened. */
export const refuseMoved = (ws: WebSocket) => refuse(ws, 'moved', 4409, 'Moved');

/** A phone the Storyteller removed from the room for this game (plan J37). */
export function refuseRemoved(ws: WebSocket): void {
	refuse(ws, 'removed', 4403, 'Removed from the room');
}

/** The sockets of one member's phone, which may have the room open more than once. */
export function memberSockets(ctx: DurableObjectState, memberId: string): WebSocket[] {
	return wholeContext(ctx)
		.getWebSockets()
		.filter((socket) => {
			const who = socket.deserializeAttachment() as Attachment | null;
			return who?.role === 'player' && who.memberId === memberId;
		});
}

/** Admins watching from Live games now, leaving out one that is going. */
function openAdmins(ctx: DurableObjectState, going?: WebSocket): number {
	return ctx.getWebSockets().filter((socket) => {
		const who = socket.deserializeAttachment() as Attachment | null;
		return who?.role === 'admin' && socket !== going && socket.readyState === WebSocket.OPEN;
	}).length;
}

/**
 * Tells everyone in the room whether an admin is watching now (Trevor, 2026-12-22, from the
 * GDPR review: nobody is watched without knowing), and the Storyteller's device whether to
 * send the whole grimoire for it. `to`: only a device that just joined, if there is one watching.
 */
export function tellAdminWatching(
	ctx: DurableObjectState,
	{ to, going }: { to?: WebSocket; going?: WebSocket } = {}
): void {
	const on = openAdmins(ctx, going) > 0;
	if (to && !on) return;
	for (const socket of to ? [to] : ctx.getWebSockets()) {
		const who = socket.deserializeAttachment() as Attachment | null;
		if (!who || ['admin', 'claim', 'waiting', 'stream', 'call-host'].includes(who.role)) continue;
		send(socket, { type: 'admin-watching', on });
		if (who.role === 'host') send(socket, { type: 'grimoire-wanted', on });
	}
}

/** This account is no admin now, so it watches the room no longer. */
export function closeAdmin(ctx: DurableObjectState, account: string): void {
	const watching = ctx.getWebSockets().filter((socket) => {
		const who = socket.deserializeAttachment() as Attachment | null;
		return who?.role === 'admin' && who.account === account;
	});
	if (!watching.length) return;
	for (const socket of watching) refuseNoRoom(socket);
	tellAdminWatching(ctx);
}

/** Whether a Storyteller's device is connected now, whichever town it has open, leaving out one that is going. */
export function hostConnected(ctx: DurableObjectState, going?: WebSocket): boolean {
	return wholeContext(ctx)
		.getWebSockets()
		.some((socket) => {
			const who = socket.deserializeAttachment() as Attachment | null;
			return who?.role === 'host' && socket !== going && socket.readyState === WebSocket.OPEN;
		});
}

/** The members with a phone connected now, leaving out one that is going. */
export function presentMembers(ctx: DurableObjectState, going?: WebSocket): Set<string> {
	const ids = new Set<string>();
	for (const socket of wholeContext(ctx).getWebSockets()) {
		const who = socket.deserializeAttachment() as Attachment | null;
		if (who?.role === 'player' && socket !== going && socket.readyState === WebSocket.OPEN)
			ids.add(who.memberId);
	}
	return ids;
}

/** Answers devices asking whether they are still connected, without waking a sleeping room. */
export function answerPings(ctx: DurableObjectState): void {
	ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(ROOM_PING, ROOM_PONG));
}
