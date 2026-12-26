import { DurableObject } from 'cloudflare:workers';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { APP_LINE_PATH } from '../src/lib/core/sync/web-push.ts';
import { clientAddress } from './http.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';
import { closeSocket, sendText } from './room-sockets.ts';

export interface AppLineEnv extends LimitsEnv {
	APP_LINES: DurableObjectNamespace<AppLine>;
	ROOM_JOINS: RateLimit;
}

/** News kept for an app that isn't running; the oldest goes first. */
const MAX_KEPT = 20;
/** An app away this long is taken for gone, and whoever had its address forgets it. */
const AWAY_MS = 30 * 24 * 60 * 60 * 1000;

/** The longest that news waits, which the privacy page promises. */
const MAX_WAIT_MS = 7 * 24 * 60 * 60 * 1000;

interface Kept {
	/** When the app last opened its line. */
	seen: number;
	/** The next piece of news' number, which the app says back once it has shown it. */
	next: number;
	news: { id: number; tag: string; news: unknown; until: number }[];
}

/**
 * What our own app on a computer hears its notifications on, as no web engine there has Web Push
 * (plan M205; Trevor, 2026-12-26: "let's get notifications on there for both"). The app holds one
 * line open while it runs, by an address that is the SHA-256 of a secret only it has. News waits
 * here until the app says it has shown it, or until it's too old to matter. The object sleeps
 * between news with the line kept (hibernation), so an app left running costs nothing.
 */
export class AppLine extends DurableObject {
	/** The route has checked that this is the app the line belongs to. */
	override async fetch(): Promise<Response> {
		const [client, server] = Object.values(new WebSocketPair());
		for (const old of this.ctx.getWebSockets()) closeSocket(old, 4000, 'Opened again');
		this.ctx.acceptWebSocket(server);
		const kept = await this.#kept();
		await this.#keep({ next: 1, ...kept, seen: Date.now(), news: kept?.news ?? [] });
		for (const one of kept?.news ?? []) sendText(server, JSON.stringify(one));
		return new Response(null, { status: 101, webSocket: client });
	}

	/** Whether there is still an app at this address; the news waits when it isn't running. */
	async tell(tag: string, news: unknown, ttlSeconds: number): Promise<boolean> {
		const kept = await this.#kept();
		if (!kept) return false;
		const until = Date.now() + Math.min(ttlSeconds * 1000, MAX_WAIT_MS);
		const one = { id: kept.next, tag, news, until };
		await this.#keep({
			...kept,
			next: kept.next + 1,
			// One with the same tag takes the place of the last.
			news: [...kept.news.filter((old) => old.tag !== tag), one].slice(-MAX_KEPT)
		});
		for (const socket of this.ctx.getWebSockets()) sendText(socket, JSON.stringify(one));
		return true;
	}

	/** A number: the news with it was shown. `off`: notifications were turned off in the app. */
	override async webSocketMessage(socket: WebSocket, said: string | ArrayBuffer): Promise<void> {
		if (said === 'off') {
			closeSocket(socket, 1000, 'Bye');
			await this.ctx.storage.deleteAlarm();
			return this.ctx.storage.deleteAll();
		}
		const kept = await this.#kept();
		const news = kept?.news.filter(({ id }) => id !== Number(said));
		if (kept && news && news.length < kept.news.length) await this.#keep({ ...kept, news });
	}

	override webSocketClose(socket: WebSocket, code: number): void {
		closeSocket(socket, code === 1005 || code === 1006 ? 1000 : code, 'Bye');
	}

	override async alarm(): Promise<void> {
		const kept = await this.#kept();
		if (kept) await this.#keep(kept);
		else await this.ctx.storage.deleteAll();
	}

	/** Without what is too old; undefined when the app is gone, or never was. */
	async #kept(): Promise<Kept | undefined> {
		const kept = await this.ctx.storage.get<Kept>('kept');
		if (!kept) return undefined;
		const now = Date.now();
		if (this.ctx.getWebSockets().length) kept.seen = now;
		if (kept.seen + AWAY_MS <= now) return undefined;
		return { ...kept, news: kept.news.filter(({ until }) => until > now) };
	}

	async #keep(kept: Kept): Promise<void> {
		await this.ctx.storage.put('kept', kept);
		const ends = kept.news.map(({ until }) => until);
		await this.ctx.storage.setAlarm(Math.min(kept.seen + AWAY_MS, ...ends));
	}
}

/** `/api/app/line/<address>`, which an app opens with the secret its address is made from. */
export async function handleAppLine(
	request: Request,
	env: AppLineEnv,
	url: URL
): Promise<Response | undefined> {
	if (!url.pathname.startsWith(APP_LINE_PATH)) return undefined;
	const id = url.pathname.slice(APP_LINE_PATH.length);
	const secret = request.headers.get('Authorization')?.replace(/^Bearer /, '');
	if (request.headers.get('Upgrade') !== 'websocket')
		return new Response('Expected a WebSocket', { status: 426 });
	if (!secret || (await sha256Hex(secret)) !== id)
		return new Response('Not allowed', { status: 403 });
	if (!(await allowed(env, env.ROOM_JOINS, clientAddress(request))))
		return new Response('Too many requests', { status: 429 });
	return env.APP_LINES.get(env.APP_LINES.idFromName(id)).fetch(request);
}
