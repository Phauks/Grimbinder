/**
 * What the server tests use to talk to the Worker as a browser does: a device with its own
 * cookies and address, and a room's socket.
 */
import {
	CHECKOUT_API,
	NOTICES_API,
	type PaymentsPage
} from '../../src/lib/core/payments/payments-api.ts';
import { env, exports } from 'cloudflare:workers';
import { expect } from 'vitest';
import {
	PRIVACY_VERSION,
	SESSION_COOKIE,
	type SessionInfo,
	type StartResponse
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import type { ClientMessage } from '../../src/lib/core/sync/room-protocol.ts';
import { ROOM_PROTOCOL } from '../../src/lib/core/sync/room.ts';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import type { Env as AppEnv } from '../index.ts';
import type { DataEnv } from '../data-service.ts';

/** The bindings of the tests' Worker: the app's and the shared data Worker's (worker.ts). */
export const testEnv = env as unknown as AppEnv & DataEnv;

const app = (exports as unknown as { default: Fetcher }).default;

/** Local, so sign-in shows its code instead of sending email (account/email.ts). */
export const SITE = 'http://localhost';

/** The admin in `ADMIN_EMAILS` (vitest-project.ts). */
export const ADMIN_EMAIL = 'admin@example.com';

/** What `signIn` gives a new account; an account already there keeps its own. */
export const FIRST_PASSWORD = 'first one, long enough';

let devices = 0;

/** One browser: its cookies, and an address of its own so rate limits don't mix between tests. */
export class Device {
	cookie: string | undefined;
	readonly address = `203.0.113.${++devices}`;

	/** Sends a request as our own pages do: JSON, with our `Origin`. */
	fetch(
		path: string,
		{ method = 'GET', body, raw, headers = {}, redirect }: RequestOptions = {}
	): Promise<Response> {
		return app.fetch(
			new Request(`${SITE}${path}`, {
				method,
				redirect,
				headers: {
					'CF-Connecting-IP': this.address,
					...(method === 'GET' ? {} : { Origin: SITE, 'Content-Type': 'application/json' }),
					...(this.cookiesFor(path) ? { Cookie: this.cookiesFor(path) } : {}),
					...headers
				},
				...(raw ? { body: raw } : body === undefined ? {} : { body: JSON.stringify(body) })
			})
		);
	}

	get(path: string, headers?: Record<string, string>): Promise<Response> {
		return this.fetch(path, { headers });
	}

	post(path: string, body: unknown = {}, headers?: Record<string, string>): Promise<Response> {
		return this.fetch(path, { method: 'POST', body, headers });
	}

	put(path: string, body: unknown, headers?: Record<string, string>): Promise<Response> {
		return this.fetch(path, { method: 'PUT', body, headers });
	}

	delete(path: string): Promise<Response> {
		return this.fetch(path, { method: 'DELETE' });
	}

	/** The code sent to `email`. */
	async askCode(email: string): Promise<string> {
		const answer = await this.post('/api/auth/start', { email });
		expect(answer.status).toBe(200);
		const { preview } = (await answer.json()) as StartResponse;
		if (!preview) throw new Error('No code was shown');
		return preview.code;
	}

	/** Signs in with a code, making the account if it is new. Returns the account's id. */
	async signIn(email: string, extra: Record<string, unknown> = {}): Promise<string> {
		const code = await this.askCode(email);
		const answer = await this.post('/api/auth/verify', {
			email,
			code,
			acceptPrivacy: PRIVACY_VERSION,
			password: FIRST_PASSWORD,
			...extra
		});
		expect(answer.status).toBe(200);
		this.keepCookie(answer);
		const { user } = (await answer.json()) as SessionInfo;
		return user!.id;
	}

	/** Keeps the cookies an answer sets, and drops the ones it clears, as a browser does. */
	keepCookie(answer: Response): void {
		const kept = new Map(this.held().map((held) => [held.split('=')[0], held]));
		for (const set of answer.headers.getSetCookie()) {
			const [held, ...rules] = set.split('; ');
			if (rules.includes('Max-Age=0')) kept.delete(held.split('=')[0]);
			else kept.set(held.split('=')[0], held);
		}
		this.cookie = kept.size ? [...kept.values()].join('; ') : undefined;
	}

	private held(): string[] {
		return this.cookie?.split('; ') ?? [];
	}

	/** The cookies a browser sends to `path`: another account's only to `/api/auth`. */
	private cookiesFor(path: string): string {
		return this.held()
			.filter((held) => held.startsWith(`${SESSION_COOKIE}=`) || path.startsWith('/api/auth/'))
			.join('; ');
	}

	/** Who the server says is signed in here. */
	async session(): Promise<SessionInfo> {
		return (await this.get('/api/auth/session')).json();
	}
}

interface RequestOptions {
	method?: string;
	body?: unknown;
	/** Sent as it is, in place of `body`. */
	raw?: Uint8Array<ArrayBuffer>;
	headers?: Record<string, string>;
	/** `manual` to see where an answer sends the browser, not the page there. */
	redirect?: 'manual';
}

export async function signedIn(email: string, username?: string): Promise<Device & { id: string }> {
	const device = new Device();
	const id = await device.signIn(email);
	if (username) {
		expect((await device.put('/api/account/username', { username })).status).toBe(200);
	}
	return Object.assign(device, { id });
}

/** Says the account's owner is 18 or over, and buys a plan from the pretend provider. Returns the subscription's id. */
export async function goPro(device: Device): Promise<string> {
	await device.put('/api/account/adult', { adult: true });
	const bought = await device.post(CHECKOUT_API, { plan: 'monthly' });
	const id = ((await bought.json()) as PaymentsPage).url.split('#paid/')[1];
	await device.post(
		`${NOTICES_API}practice-test`,
		{ id },
		{
			'Practice-Signature': 'practice'
		}
	);
	return id;
}

/** A message from the room, as sent. */
export type FromRoom = { type: string } & Record<string, unknown>;

/** One phone, or the Storyteller's device, connected to a room. */
export class RoomPhone {
	readonly messages: FromRoom[] = [];
	closed: { code: number; reason: string } | undefined;
	private readonly waiting = new Set<() => void>();

	private constructor(
		private readonly socket: WebSocket,
		readonly key: string
	) {
		socket.accept();
		socket.addEventListener('message', (event) => {
			this.messages.push(JSON.parse(event.data as string) as FromRoom);
			for (const check of this.waiting) check();
		});
		socket.addEventListener('close', (event) => {
			this.closed = { code: event.code, reason: event.reason };
			for (const check of this.waiting) check();
		});
	}

	static async connect(
		code: string,
		role: 'host' | 'player' | 'town' | 'stream' | 'claim',
		key = newKey(),
		device = new Device(),
		hello: {
			host?: string;
			protocol?: number;
			rules?: number;
			recorded?: true;
			slow?: true;
			standIn?: true;
			member?: string;
			place?: string;
			game?: string;
			inbox?: boolean;
		} = {}
	): Promise<RoomPhone> {
		const answer = await device.get(`/api/room/${code}`, { Upgrade: 'websocket' });
		expect(answer.status).toBe(101);
		const phone = new RoomPhone(answer.webSocket!, key);
		phone.send({ type: 'hello', role, key, protocol: ROOM_PROTOCOL, ...hello });
		return phone;
	}

	/** A socket some other route opened, such as a voice channel's. */
	static on(answer: Response): RoomPhone {
		expect(answer.status).toBe(101);
		return new RoomPhone(answer.webSocket!, '');
	}

	/** An admin's device, watching from Live games. */
	static async watch(code: string, device: Device): Promise<RoomPhone> {
		const headers = { Upgrade: 'websocket', Origin: SITE };
		const answer = await device.get(`/api/admin/games/${code}`, headers);
		expect(answer.status).toBe(101);
		const phone = new RoomPhone(answer.webSocket!, '');
		phone.send({ type: 'hello', role: 'town', key: newKey(), protocol: ROOM_PROTOCOL });
		await phone.until(() => phone.last('town-view'), 'the town');
		return phone;
	}

	send(message: ClientMessage): void {
		this.sendRaw(JSON.stringify(message));
	}

	sendRaw(text: string): void {
		this.socket.send(text);
	}

	close(): void {
		this.socket.close(1000, 'Bye');
	}

	last(type: string): FromRoom | undefined {
		return this.messages.findLast((m) => m.type === type);
	}

	/** Waits for `ready` to hold, checked on every message; fails after two seconds. */
	until<T>(ready: () => T | undefined | false, what = 'the room to answer'): Promise<T> {
		return new Promise((resolve, reject) => {
			const check = () => {
				const found = ready();
				if (!found) return;
				this.waiting.delete(check);
				clearTimeout(timer);
				resolve(found);
			};
			const timer = setTimeout(() => {
				this.waiting.delete(check);
				reject(new Error(`Gave up waiting for ${what}`));
			}, 2000);
			this.waiting.add(check);
			check();
		});
	}
}

export function newKey(): string {
	return [...crypto.getRandomValues(new Uint8Array(32))]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');
}

/** The member id the room gives a phone's key. */
export async function memberId(key: string): Promise<string> {
	return (await sha256Hex(key)).slice(0, 24);
}

/** Opens a room and connects its Storyteller, signed in when their `device` is. */
export async function openRoom(device = new Device()): Promise<{ code: string; host: RoomPhone }> {
	const key = newKey();
	const answer = await device.post('/api/rooms', { hostKeyHash: await sha256Hex(key) });
	expect(answer.status).toBe(200);
	const { code } = (await answer.json()) as { code: string };
	const host = await RoomPhone.connect(code, 'host', key, device);
	await host.until(() => host.last('host-view'));
	return { code, host };
}
