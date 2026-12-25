import { DurableObject } from 'cloudflare:workers';
import type { LiveEvent } from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { closeSocket, sendText } from '../room-sockets.ts';

/** Devices one account keeps open at once; the oldest makes room. */
const MAX_OPEN = 8;
/** A socket this old is closed at the next event: the app opens another, signed in again. */
const MAX_AGE_MS = 60 * 60 * 1000;

/**
 * One account's open apps, by the account's id: each has a socket here while it is on the
 * screen, and is told of new messages as they are sent. It stores nothing, and sleeps between
 * events with its sockets kept (hibernation), so an open app costs nothing while nobody writes.
 */
export class AccountLine extends DurableObject {
	/** The route (routes.ts) has checked who is asking. */
	override async fetch(): Promise<Response> {
		const [client, server] = Object.values(new WebSocketPair());
		const open = this.ctx.getWebSockets();
		if (open.length >= MAX_OPEN) {
			const oldest = open.sort((a, b) => this.opened(a) - this.opened(b))[0];
			closeSocket(oldest, 4000, 'Opened on another device');
		}
		this.ctx.acceptWebSocket(server);
		server.serializeAttachment(Date.now());
		return new Response(null, { status: 101, webSocket: client });
	}

	private opened(socket: WebSocket): number {
		return (socket.deserializeAttachment() as number | null) ?? 0;
	}

	/** Whether an app was open to hear it. */
	async tell(event: LiveEvent): Promise<boolean> {
		const text = JSON.stringify(event);
		const open = this.ctx.getWebSockets();
		for (const socket of open) {
			if (Date.now() - this.opened(socket) > MAX_AGE_MS) closeSocket(socket, 4001, 'Sign in again');
			else sendText(socket, text);
		}
		return open.length > 0;
	}

	/** Nothing is sent this way: everything an app does is a request of its own. */
	override webSocketMessage(): void {}

	override webSocketClose(socket: WebSocket, code: number): void {
		closeSocket(socket, code === 1005 || code === 1006 ? 1000 : code, 'Bye');
	}
}
