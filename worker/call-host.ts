/**
 * SPIKE, not for main: a program on the Storyteller's own computer (spikes/call-host) that carries
 * the room's voices and pictures in place of Cloudflare's Realtime SFU. It dials out to the room
 * with a key the room made, and answers the same requests over that socket, so the room asks it
 * through the same class and people's devices need no change. The room still decides who gets whose
 * tracks. When the program goes, the call moves to Cloudflare and everyone joins again by itself.
 */
import { Sfu, sfuOf, type RealtimeEnv } from './realtime-sfu.ts';
import { sendText } from './room-sockets.ts';

const KEY = 'call-host-key';
/** The program says it is there every 2 s; this long without a word and it is gone. */
const SILENT_MS = 6000;
/** A request the program doesn't answer in this long fails, as one to Cloudflare would. */
const ANSWER_MS = 8000;

interface Host {
	ws: WebSocket;
	next: number;
	waiting: Map<number, (answer: { status: number; body: unknown }) => void>;
	timer?: ReturnType<typeof setTimeout>;
	sfu: Sfu;
}

const hosts = new WeakMap<DurableObjectState, Host>();

function programSocket(ctx: DurableObjectState): WebSocket | undefined {
	return ctx.getWebSockets('call-host').find((ws) => ws.readyState === WebSocket.OPEN);
}

function hostOf(ctx: DurableObjectState): Host | undefined {
	const ws = programSocket(ctx);
	if (!ws) return undefined;
	const known = hosts.get(ctx);
	if (known?.ws === ws) return known;
	const host: Host = {
		ws,
		next: 1,
		waiting: new Map(),
		sfu: new Sfu('host', '', (input, init) => {
			const path = String(input).split('/apps/host')[1];
			const id = host.next++;
			return new Promise<Response>((resolve, reject) => {
				const late = setTimeout(() => {
					host.waiting.delete(id);
					reject(new Error('the host program did not answer'));
				}, ANSWER_MS);
				host.waiting.set(id, ({ status, body }) => {
					clearTimeout(late);
					resolve(Response.json(body, { status }));
				});
				const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : {};
				sendText(ws, JSON.stringify({ id, method: init?.method, path, body }));
			});
		})
	};
	hosts.set(ctx, host);
	return host;
}

/** The host's program while it is there, or Cloudflare. */
export function callSfu(host: { ctx: DurableObjectState; env: RealtimeEnv }): Sfu | undefined {
	return hostOf(host.ctx)?.sfu ?? sfuOf(host.env);
}

export const hosted = (ctx: DurableObjectState): boolean => programSocket(ctx) !== undefined;

/** A new key for the Storyteller to start the program with; an older one stops working. */
export async function newHostKey(ctx: DurableObjectState): Promise<string> {
	const key = crypto.randomUUID() + crypto.randomUUID();
	await ctx.storage.put(KEY, key);
	return key;
}

/** The program connecting, on `/api/room/<code>/call-host`; undefined for any other request. */
export async function programConnects(
	ctx: DurableObjectState,
	request: Request,
	changed: () => void
): Promise<Response | undefined> {
	if (!new URL(request.url).pathname.endsWith('/call-host')) return undefined;
	const key = await ctx.storage.get<string>(KEY);
	if (!key || request.headers.get('Authorization') !== `Bearer ${key}`)
		return new Response('Wrong key', { status: 403 });
	for (const old of ctx.getWebSockets('call-host')) old.close(4403, 'Another one took over');
	const [client, server] = Object.values(new WebSocketPair());
	ctx.acceptWebSocket(server, ['call-host']);
	server.serializeAttachment({ role: 'call-host' });
	heard(ctx, changed);
	changed();
	return new Response(null, { status: 101, webSocket: client });
}

function heard(ctx: DurableObjectState, changed: () => void): void {
	const host = hostOf(ctx);
	if (!host) return;
	clearTimeout(host.timer ?? null);
	host.timer = setTimeout(() => {
		console.log('call host silent');
		// Closed at our end now: a computer asleep never says so.
		host.ws.close(4408, 'Silent');
		programGone(ctx, host.ws, changed);
	}, SILENT_MS);
}

export function programMessage(ctx: DurableObjectState, raw: string, changed: () => void): void {
	heard(ctx, changed);
	const message = JSON.parse(raw) as { id?: number; status: number; body: unknown };
	if (!message.id) return;
	const host = hostOf(ctx);
	host?.waiting.get(message.id)?.(message);
	host?.waiting.delete(message.id);
}

export function programGone(ctx: DurableObjectState, ws: WebSocket, changed: () => void): void {
	const host = hosts.get(ctx);
	if (host?.ws !== ws) return;
	clearTimeout(host.timer ?? null);
	hosts.delete(ctx);
	for (const answer of host.waiting.values()) answer({ status: 410, body: {} });
	changed();
}

/** Whether `ws` is the program's: its attachment is none of the room's own kinds of device. */
export const isProgram = (ws: WebSocket): boolean =>
	(ws.deserializeAttachment() as { role?: string } | null)?.role === 'call-host';
