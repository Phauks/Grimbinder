import { MessageLimit } from './message-limit.ts';
import { accountTags, requestAccount } from './room-accounts.ts';
import { gamePaused, openedTag, PAUSED, type MaintenanceEnv } from './room-maintenance.ts';
import { answerPings, closeSocket, type Attachment } from './room-sockets.ts';

/** What a room does for the connection of every device, before it reads what the device says. */
export class DeviceSockets {
	readonly #busy = new WeakMap<WebSocket, Promise<void>>();

	readonly #limit = new MessageLimit();
	readonly #ctx: DurableObjectState;
	readonly #env: MaintenanceEnv;

	constructor(ctx: DurableObjectState, env: MaintenanceEnv) {
		this.#ctx = ctx;
		this.#env = env;
		answerPings(ctx);
	}

	/** The answer that opens a device's socket. `admin`: one watching from Live games. */
	open(request: Request, admin: boolean): Response {
		return new Response(null, { status: 101, webSocket: this.accept(request, admin).client });
	}

	/** Both ends of a device's socket, for a server that tells it something first. */
	accept(request: Request, admin = false): { client: WebSocket; server: WebSocket } {
		const [client, server] = Object.values(new WebSocketPair());
		const account = requestAccount(request);
		this.#ctx.acceptWebSocket(server, [openedTag(), ...(admin ? [] : accountTags(account))]);
		if (admin) server.serializeAttachment({ role: 'admin', account } satisfies Attachment);
		return { client, server };
	}

	/**
	 * Runs `read` for a message from `ws`: at once, or in turn while the room doesn't know it yet.
	 * A device sends what it wants next right behind its hello (its call, its answers), while the
	 * room may still be asking its account whether it may join. Those wait for the hello, or the
	 * room would take them for a stranger's and drop them: a device whose `voice-ready` was dropped
	 * got no chat and no call until it connected again. In memory only: a room with a hello under
	 * way doesn't sleep.
	 */
	async take(ws: WebSocket, read: () => Promise<void>): Promise<void> {
		if (!this.#limit.allows(ws, Date.now())) return closeSocket(ws, 4429, 'Too many messages');
		if (gamePaused(this.#env, this.#ctx, ws)) return closeSocket(ws, ...PAUSED);
		const before = this.#busy.get(ws);
		if (!before && ws.deserializeAttachment()) return read();
		const turn = (before ?? Promise.resolve()).then(read);
		const done = turn
			.catch(() => {})
			.then(() => {
				if (this.#busy.get(ws) === done) this.#busy.delete(ws);
			});
		this.#busy.set(ws, done);
		return turn;
	}
}
