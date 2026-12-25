import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import {
	BEAT_MS,
	CALL_HOST_FORMAT,
	CALL_HOST_FORMAT_HEADER,
	SILENT_MS,
	STEADY_MS,
	type CallHostAsk
} from '../src/lib/core/sync/call-host.ts';
import {
	callHostConnects,
	callHostGone,
	callHostId,
	callHostSays,
	callSfu,
	newCallHostKey
} from './call-host.ts';
import {
	ADMIN_EMAIL,
	Device,
	newKey,
	openRoom,
	RoomPhone,
	signedIn,
	type FromRoom
} from './testing/client.ts';

/** The program on the Storyteller's computer: it answers as our call service would. */
class Program {
	readonly asked: string[] = [];
	readonly heard: { type: string }[] = [];
	closed: number | undefined;
	readonly #ws: WebSocket;
	#sessions = 0;

	constructor(ws: WebSocket) {
		this.#ws = ws;
		ws.accept();
		ws.addEventListener('close', (event) => {
			this.closed = event.code;
		});
		ws.addEventListener('message', (event) => {
			const message = JSON.parse(event.data as string) as CallHostAsk;
			this.heard.push(message);
			if (message.type !== 'ask') return;
			this.asked.push(message.path);
			this.say({ type: 'answer', id: message.id, status: 201, body: this.answer(message.path) });
		});
	}

	answer(path: string): unknown {
		if (path === '/sessions/new') return { sessionId: `on-host-${++this.#sessions}` };
		return { sessionDescription: { type: 'answer', sdp: 'from the program' }, tracks: [] };
	}

	say(message: unknown): void {
		this.#ws.send(JSON.stringify(message));
	}

	close(): void {
		this.#ws.close(1000, 'closing');
	}
}

const path = (code: string) => `/api/room/${code}/call-host`;
const withKey = (key: string) => ({ Authorization: `Bearer ${key}` });
const asProgram = (key: string, format = CALL_HOST_FORMAT) => ({
	...withKey(key),
	Upgrade: 'websocket',
	[CALL_HOST_FORMAT_HEADER]: String(format)
});

/** A room told by an admin, with a call on, a player in it, and a key for the program. */
async function call() {
	const admin = await signedIn(ADMIN_EMAIL);
	const { code, host } = await openRoom(admin);
	const player = await RoomPhone.connect(code, 'player', newKey());
	await player.until(() => player.last('player-view'), 'joining');
	const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
	say(host, { type: 'voice-ready' });
	say(host, { type: 'voice-on', on: true });
	say(player, { type: 'voice-ready' });
	await player.until(() => player.last('voice-view')?.on, 'the call');
	const made = await admin.post(path(code), {}, withKey(host.key));
	expect(made.status).toBe(200);
	const { key } = (await made.json()) as { key: string };
	const connect = async () => {
		const answer = await new Device().get(path(code), asProgram(key));
		expect(answer.status).toBe(101);
		return new Program(answer.webSocket!);
	};
	return { admin, code, host, player, key, say, connect };
}

const since = (phone: RoomPhone, from: number, type: string): FromRoom | undefined =>
	phone.messages.slice(from).findLast((m) => m.type === type);

describe('the call on the Storyteller’s own computer', () => {
	it('moves to the program while it is there, and every device is told to join again', async () => {
		const { host, player, say, connect } = await call();
		let from = player.messages.length;
		const program = await connect();
		await player.until(() => since(player, from, 'voice-ice'), 'the call moving');
		expect(since(player, from, 'voice-view')).toMatchObject({ onHost: true, pro: true });

		const tracks = [{ mid: '0', name: 'mic', kind: 'audio' }];
		say(player, { type: 'voice-join', sdp: 'offer', tracks });
		await player.until(() => player.last('voice-joined'), 'joining');
		expect(player.last('voice-joined')).toMatchObject({ sdp: 'from the program' });
		expect(program.asked).toEqual(['/sessions/new', '/sessions/on-host-1/tracks/new']);

		// Nothing of the room or its game: only what our call service would be asked.
		say(host, { type: 'voice-phase', phase: 'night' });
		await player.until(() => since(player, from, 'voice-view'));
		expect(new Set(program.heard.map((message) => message.type))).toEqual(new Set(['ask']));

		from = player.messages.length;
		program.close();
		// This server has no call service of its own, so there is no call to go back to.
		await player.until(() => since(player, from, 'voice-unavailable'), 'the call moving back');
		expect(since(player, from, 'voice-view')?.onHost).toBeUndefined();
	});

	it('goes back to our servers when the Storyteller says so, and the key stops working', async () => {
		const { admin, code, host, player, key, connect } = await call();
		const program = await connect();
		await player.until(() => player.last('voice-view')?.onHost, 'the call moving');
		const ended = await admin.fetch(path(code), { method: 'DELETE', headers: withKey(host.key) });
		expect(ended.status).toBe(200);
		await player.until(() => !player.last('voice-view')?.onHost, 'the call moving back');
		expect(program.closed).toBe(4403);
		expect((await new Device().get(path(code), asProgram(key))).status).toBe(403);
	});

	it('is for admins who tell the room, and a program of this format with its key', async () => {
		const { admin, code, host, key } = await call();
		const someone = await signedIn('someone@example.com');
		expect((await someone.post(path(code), {}, withKey(host.key))).status).toBe(404);
		expect((await admin.post(path(code), {}, withKey(newKey()))).status).toBe(404);
		expect((await admin.post(path(code))).status).toBe(400);
		const program = new Device();
		expect((await program.get(path(code), asProgram(newKey()))).status).toBe(403);
		expect((await program.get(path(code), asProgram(host.key))).status).toBe(403);
		expect((await program.get(path(code), asProgram(key, 99))).status).toBe(426);
	});
});

describe('a game streamed while the program carries the call', () => {
	it('tells the stream’s page there is no call, until our servers carry it again', async () => {
		const { code, host, player, say, connect } = await call();
		const seats = [{ seatId: 's1', seatNumber: 1, dead: false }];
		say(host, { type: 'publish', gameId: 'g1', state: { seats } });
		say(host, { type: 'stream-allow', on: true });
		await player.until(() => player.last('stream-status')?.on, 'streaming allowed');
		const secret = newKey() + newKey();
		const hash = await sha256Hex(secret);
		say(player, { type: 'stream-start', hash, agreed: true, adult: true, layout: 'table' });
		await host.until(() => host.last('stream-status')?.live, 'the stream');
		const page = await RoomPhone.connect(code, 'stream', secret);
		await page.until(() => page.last('stream-view')?.call === true, 'the call');

		const program = await connect();
		await page.until(() => page.last('stream-view')?.call === false, 'no call for the page');
		say(page, { type: 'voice-join' });
		await page.until(() => page.last('voice-unavailable'), 'the page being turned away');
		expect(program.asked).toEqual([]);

		program.close();
		await page.until(() => page.last('stream-view')?.call === true, 'the call again');
	});
});

describe('a program that drops', () => {
	beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
	afterEach(() => void vi.useRealTimers());

	/** The parts of a room the program needs, and what it was told. */
	async function room() {
		const stored = new Map<string, unknown>();
		const sockets: WebSocket[] = [];
		const ctx = {
			storage: {
				get: async (key: string) => stored.get(key),
				put: async (key: string, value: unknown) => void stored.set(key, value),
				delete: async (key: string) => stored.delete(key)
			},
			getWebSockets: () => sockets,
			acceptWebSocket: (ws: WebSocket) => {
				ws.accept();
				sockets.unshift(ws);
			}
		} as unknown as DurableObjectState;
		const moves: ('program' | 'ours')[] = [];
		const moved = () => void moves.push(callHostId(ctx) ? 'program' : 'ours');
		const { key } = await newCallHostKey(ctx, true, moved);
		const connect = async () => {
			const request = new Request(`https://room${path('123456')}`, { headers: asProgram(key!) });
			const answer = await callHostConnects(ctx, request, moved);
			expect(answer?.status).toBe(101);
			return sockets[0];
		};
		const beat = (ws: WebSocket) => callHostSays(ctx, ws, '{"type":"beat"}', moved);
		return { ctx, moves, moved, connect, beat };
	}

	it('is gone once it falls silent, with everything asked of it', async () => {
		const { ctx, moves, connect, beat } = await room();
		const ws = await connect();
		expect(moves).toEqual(['program']);
		vi.advanceTimersByTime(BEAT_MS);
		beat(ws);
		vi.advanceTimersByTime(SILENT_MS - 1);
		expect(callHostId(ctx)).toBeDefined();
		const asked = callSfu({ ctx, env: {} })!.newSession();
		vi.advanceTimersByTime(1);
		await expect(asked).rejects.toThrow('410');
		expect(moves).toEqual(['program', 'ours']);
	});

	it('carries the call again only once it has stayed a while', async () => {
		const { ctx, moves, moved, connect, beat } = await room();
		callHostGone(ctx, await connect(), moved);
		expect(moves).toEqual(['program', 'ours']);
		const ws = await connect();
		for (let at = 0; at < STEADY_MS - BEAT_MS; at += BEAT_MS) {
			vi.advanceTimersByTime(BEAT_MS);
			beat(ws);
		}
		expect(callHostId(ctx)).toBeUndefined();
		expect(moves).toEqual(['program', 'ours']);
		vi.advanceTimersByTime(BEAT_MS);
		beat(ws);
		expect(moves).toEqual(['program', 'ours', 'program']);
	});
});
