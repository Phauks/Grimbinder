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
	newCallHostKey,
	programAsked
} from './call-host.ts';
import { Device, newKey, openRoom, RoomPhone, type FromRoom } from './testing/client.ts';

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

/** A room, with a call on, a player in it, and a key for the program. */
async function call() {
	const { code, host } = await openRoom();
	const player = await RoomPhone.connect(code, 'player', newKey());
	await player.until(() => player.last('player-view'), 'joining');
	const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
	say(host, { type: 'voice-ready' });
	say(host, { type: 'voice-on', on: true });
	say(player, { type: 'voice-ready' });
	await player.until(() => player.last('voice-view')?.on, 'the call');
	const made = await new Device().post(path(code), {}, withKey(host.key));
	expect(made.status).toBe(200);
	const { key } = (await made.json()) as { key: string };
	const connect = async () => {
		const answer = await new Device().get(path(code), asProgram(key));
		expect(answer.status).toBe(101);
		return new Program(answer.webSocket!);
	};
	/** Connects the program, and moves the call to it as Save in Change call does. */
	const move = async () => {
		const program = await connect();
		say(host, { type: 'voice-program', on: true });
		return program;
	};
	return { code, host, player, key, say, connect, move };
}

const since = (phone: RoomPhone, from: number, type: string): FromRoom | undefined =>
	phone.messages.slice(from).findLast((m) => m.type === type);

describe('the call on the Storyteller’s own computer', () => {
	it('moves to the program while it is there, and every device is told to join again', async () => {
		const { host, player, say, move } = await call();
		let from = player.messages.length;
		const program = await move();
		await player.until(() => since(player, from, 'voice-ice'), 'the call moving');
		expect(since(player, from, 'voice-view')).toMatchObject({ onHost: true, pro: true });

		const tracks = [{ mid: '0', name: 'mic', kind: 'audio' }];
		// A browser that can't lock what it sends stays out: the program would hear it.
		say(player, { type: 'voice-join', sdp: 'offer', tracks });
		await player.until(() => since(player, from, 'voice-unavailable'), 'being turned down');
		expect(player.last('voice-unavailable')).toMatchObject({ reason: 'no-lock' });
		expect(program.asked).toEqual([]);
		say(player, { type: 'voice-join', sdp: 'offer', tracks, locked: true });
		await player.until(() => player.last('voice-joined'), 'joining');
		expect(player.last('voice-joined')).toMatchObject({ sdp: 'from the program' });
		expect(program.asked).toEqual(['/sessions/new', '/sessions/on-host-1/tracks/new']);

		// Its key to lock with, which the program never sees.
		const { own } = (await player.until(() => player.last('voice-keys'), 'its keys')) as {
			own?: { audio: { key: string } };
		};
		expect(own?.audio.key).toMatch(/^[0-9a-f]{32}$/);
		expect(JSON.stringify(program.heard)).not.toContain(own!.audio.key);

		// Nothing of the room or its game but who is in the call, for the program's window.
		say(host, { type: 'voice-phase', phase: 'night' });
		await player.until(() => since(player, from, 'voice-view'));
		expect(new Set(program.heard.map((message) => message.type))).toEqual(
			new Set(['ask', 'people'])
		);
		const told = program.heard.findLast((message) => message.type === 'people');
		expect(told).toEqual({
			type: 'people',
			people: { 'on-host-1': expect.any(String) }
		});

		from = player.messages.length;
		program.close();
		// This server has no call service of its own, so there is no call to go back to.
		await player.until(() => since(player, from, 'voice-unavailable'), 'the call moving back');
		expect(since(player, from, 'voice-view')?.onHost).toBeUndefined();
	});

	it('stops a shared screen as it moves, and only who sees the screen has its key', async () => {
		const { host, player, say, move } = await call();
		say(host, { type: 'voice-screens', on: true });
		const program = await move();
		await player.until(() => player.last('voice-view')?.onHost, 'the call moving');
		const tracks = ['mic', 'screen'].map((name, i) => {
			const kind = i ? 'video' : 'audio';
			return { mid: String(i), name, kind, ...(i && { idle: true }) };
		});
		for (const phone of [host, player]) {
			say(phone, { type: 'voice-join', sdp: 'offer', tracks, locked: true });
			await phone.until(() => phone.last('voice-joined'), 'joining');
		}
		type Keys = { from: Record<string, { screen?: { key: string } }> };
		const theirs = () =>
			Object.values((player.last('voice-keys') as unknown as Keys | undefined)?.from ?? {});
		await player.until(() => theirs().length === 1, 'the keys to the Storyteller');
		expect(theirs()[0].screen).toBeUndefined();
		say(host, { type: 'voice-screen', on: true });
		await player.until(() => player.last('voice-view')?.screen, 'the shared screen');
		await player.until(() => theirs()[0]?.screen, 'its key');
		expect(JSON.stringify(program.heard)).not.toContain(theirs()[0].screen!.key);

		program.close();
		await player.until(() => !player.last('voice-view')?.onHost, 'the call moving back');
		expect(player.last('voice-view')?.screen).toBeUndefined();
	});

	it('goes back to our servers when the Storyteller says so, and the key stops working', async () => {
		const { code, host, player, key, say, move } = await call();
		const program = await move();
		await player.until(() => player.last('voice-view')?.onHost, 'the call moving');
		say(host, { type: 'voice-program', on: false });
		await player.until(() => !player.last('voice-view')?.onHost, 'the call moving back');
		await vi.waitFor(() => expect(program.closed).toBe(4403));
		expect((await new Device().get(path(code), asProgram(key))).status).toBe(403);
	});

	it('stays when someone else becomes Storyteller, and says it is lent to them', async () => {
		const { code, host, player, move } = await call();
		player.send({ type: 'request', name: 'Ana' });
		type Mine = { me: { memberId: string; name?: string } };
		const me = () => (player.last('player-view') as unknown as Mine).me;
		await player.until(() => me().name, 'the name');
		const program = await move();
		await host.until(() => host.last('voice-ice')?.computer, 'the call moving');
		const { id } = host.last('voice-ice')!.computer as { id: string };
		expect(host.last('voice-ice')!.computer).toEqual({ id });

		const codeHash = await sha256Hex('123456');
		host.send({ type: 'open-transfer', codeHash, bringGame: false, to: me().memberId });
		await player.until(() => player.last('transfer-offer'), 'the offer');
		const claim = await RoomPhone.connect(code, 'claim', undefined, new Device(), {
			member: player.key
		});
		claim.send({ type: 'take-room', offer: true });
		await claim.until(() => claim.last('transferred'), 'the hand-over');
		const next = await RoomPhone.connect(code, 'host', claim.key);
		next.sendRaw(JSON.stringify({ type: 'voice-ready' }));
		await next.until(() => next.last('voice-ice'), 'where to connect');
		expect(next.last('voice-ice')).toMatchObject({ locked: true, computer: { id, lent: true } });
		expect(player.last('voice-view')).toMatchObject({ onHost: true, pro: true });
		expect(program.closed).toBeUndefined();
	});

	it('moves nothing by opening the program, and tells only the Storyteller about it', async () => {
		const { host, player, say, connect } = await call();
		const program = await connect();
		await host.until(() => host.last('call-program')?.open, 'the program');
		expect(host.last('call-program')).toEqual({ type: 'call-program', open: true, on: false });

		say(host, { type: 'voice-program', test: true });
		await host.until(() => program.heard.some((m) => m.type === 'speed'), 'the test');
		program.say({ type: 'speed', up: 22.5 });
		await host.until(() => host.last('call-program')?.up, 'its upload');
		expect(host.last('call-program')).toMatchObject({ on: false, up: 22.5 });

		// A player can't move the call.
		const from = player.messages.length;
		say(player, { type: 'voice-program', on: true });
		say(player, { type: 'voice-ready' });
		await player.until(() => since(player, from, 'voice-view'), 'the room hearing them');
		expect(player.last('voice-view')?.onHost).toBeUndefined();
		expect(player.last('call-program')).toBeUndefined();
		expect(program.asked).toEqual([]);
	});

	it('goes to a program opened again, once the Storyteller chose one', async () => {
		const { code, host, player, move } = await call();
		await move();
		await player.until(() => player.last('voice-view')?.onHost, 'the call moving');
		const again = await new Device().post(path(code), {}, withKey(host.key));
		await player.until(() => !player.last('voice-view')?.onHost, 'the old key letting go');
		expect(host.last('call-program')).toMatchObject({ open: false, on: true });
		const { key } = (await again.json()) as { key: string };
		await new Device().get(path(code), asProgram(key)).then((a) => a.webSocket!.accept());
		await player.until(() => player.last('voice-view')?.onHost, 'the call moving there again');
	});

	it('is for whoever runs the room, and a program of this format with its key', async () => {
		const { code, host, key } = await call();
		const someone = new Device();
		expect((await someone.post(path(code), {}, withKey(newKey()))).status).toBe(404);
		expect((await someone.post(path(code))).status).toBe(400);
		const program = new Device();
		expect((await program.get(path(code), asProgram(newKey()))).status).toBe(403);
		expect((await program.get(path(code), asProgram(host.key))).status).toBe(403);
		expect((await program.get(path(code), asProgram(key, 99))).status).toBe(426);
	});
});

describe('a game streamed while the program carries the call', () => {
	it('tells the stream’s page there is no call, until our servers carry it again', async () => {
		const { code, host, player, say, move } = await call();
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

		const program = await move();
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
			waitUntil: () => {},
			getWebSockets: () => sockets,
			acceptWebSocket: (ws: WebSocket) => {
				ws.accept();
				sockets.unshift(ws);
			}
		} as unknown as DurableObjectState;
		const moves: ('program' | 'ours')[] = [];
		const moved = () => void moves.push(callHostId(ctx) ? 'program' : 'ours');
		const { key } = await newCallHostKey(ctx, 'owner', moved);
		await programAsked(ctx, { type: 'voice-program', on: true }, moved);
		const connect = async () => {
			const request = new Request(`https://room${path('123456')}`, { headers: asProgram(key) });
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

	it('takes its installers only from the workflow that builds them', async () => {
		const put = await new Device().fetch('/api/call-host/program/windows', {
			method: 'PUT',
			headers: withKey('a.b.c'),
			body: 'not the program'
		});
		expect(put.status).toBe(403);
	});
});
