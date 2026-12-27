import { runInDurableObject } from 'cloudflare:test';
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
	ASK_MS,
	type CallComputers,
	type CallServers
} from '../src/lib/core/sync/call-computers.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { callHostConnects, computerMessage, offerCallComputer } from './call-computers.ts';
import {
	callComputer,
	callHostGone,
	callHostId,
	callHostSays,
	callSfu,
	type CallRoom
} from './call-host.ts';
import { endReportedStream, reportedStream } from './stream-report.ts';
import {
	Device,
	memberId,
	newKey,
	openRoom,
	RoomPhone,
	testEnv,
	type FromRoom
} from './testing/client.ts';

/** The program on someone's computer: it answers as our call service would. */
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
			this.say({
				type: 'answer',
				id: message.id,
				status: 201,
				body: this.answer(message.path, message.body as object)
			});
		});
	}

	answer(path: string, body: { tracks?: { mid?: string; location?: string }[] }): unknown {
		if (path === '/sessions/new') return { sessionId: `on-host-${++this.#sessions}` };
		const tracks = (body.tracks ?? []).map((track, i) => ({
			...track,
			mid: track.mid ?? `out-${i}`
		}));
		// It offers what it sends a device, and answers what a device sends.
		const type = tracks.some((track) => track.location === 'remote') ? 'offer' : 'answer';
		return { sessionDescription: { type, sdp: 'from the program' }, tracks };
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
	/** Connects the program, and picks its computer in Servers. */
	const move = async () => {
		const program = await connect();
		const mine = await host.until(() => servers(host).mine, 'the offer');
		say(host, { type: 'voice-server', computer: mine.id });
		return program;
	};
	/** `phone`'s person offers their own computer. */
	const offer = async (phone: RoomPhone) => {
		const answer = await new Device().post(path(code), {}, withKey(phone.key));
		const own = (await answer.json()) as { key: string };
		const socket = await new Device().get(path(code), asProgram(own.key));
		const program = new Program(socket.webSocket!);
		const { id } = await phone.until(() => servers(phone).mine, 'their offer');
		return { program, id, key: own.key };
	};
	return { code, host, player, key, say, connect, move, offer };
}

const servers = (phone: RoomPhone) =>
	(phone.last('voice-servers') ?? { computers: [] }) as unknown as CallServers;

const since = (phone: RoomPhone, from: number, type: string): FromRoom | undefined =>
	phone.messages.slice(from).findLast((m) => m.type === type);

describe('the call on someone’s own computer', () => {
	it('moves to the program while it is there, and every device is told to join again', async () => {
		const { host, player, say, move } = await call();
		let from = player.messages.length;
		const program = await move();
		await player.until(() => since(player, from, 'voice-ice'), 'the call moving');
		expect(since(player, from, 'voice-view')).toMatchObject({ onHost: true, pro: true });
		// HD comes from that computer: our servers' HD is still for Pro.
		expect(since(player, from, 'voice-view')?.paid).toBeUndefined();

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

	it('goes back to our servers when the Storyteller says so, with the computer still offered', async () => {
		const { host, player, say, move } = await call();
		const program = await move();
		await player.until(() => servers(player).at, 'the call moving');
		say(host, { type: 'voice-server' });
		await player.until(() => !servers(player).at, 'the list saying so');
		await player.until(() => !player.last('voice-view')?.onHost, 'the call moving back');
		expect(program.heard.at(-1)).toEqual({ type: 'idle' });
		expect(program.closed).toBeUndefined();
		expect(servers(player).computers).toHaveLength(1);
	});

	it('leaves a computer its person takes back, whose key then stops working', async () => {
		const { code, player, host, key, say, move } = await call();
		const program = await move();
		await player.until(() => servers(player).at, 'the call moving');
		say(host, { type: 'voice-computer', off: true });
		await player.until(() => !servers(player).computers.length, 'the offer going');
		await player.until(() => !player.last('voice-view')?.onHost, 'the call moving back');
		await vi.waitFor(() => expect(program.closed).toBe(4403));
		expect((await new Device().get(path(code), asProgram(key))).status).toBe(403);
	});

	it('leaves the Storyteller’s computer when someone else becomes Storyteller, who can pick it again', async () => {
		const { code, host, player, key, move, say } = await call();
		player.send({ type: 'request', name: 'Ana' });
		type Mine = { me: { memberId: string; name?: string } };
		const me = () => (player.last('player-view') as unknown as Mine).me;
		await player.until(() => me().name, 'the name');
		const program = await move();
		await host.until(() => host.last('voice-ice')?.computer, 'the call moving');
		const { id } = host.last('voice-ice')!.computer as { id: string };
		expect(host.last('voice-ice')!.computer).toEqual({ id, by: 'storyteller', mine: true });
		expect(player.last('voice-ice')!.computer).toEqual({ id, by: 'storyteller' });

		const codeHash = await sha256Hex('123456');
		host.send({ type: 'open-transfer', codeHash, bringGame: false, to: me().memberId });
		await player.until(() => player.last('transfer-offer'), 'the offer');
		const claim = await RoomPhone.connect(code, 'claim', undefined, new Device(), {
			member: player.key
		});
		claim.send({ type: 'take-room', offer: true });
		await claim.until(() => claim.last('transferred'), 'the hand-over');
		const next = await RoomPhone.connect(code, 'host', claim.key);
		say(next, { type: 'voice-ready' });
		await next.until(() => next.last('voice-servers') && !servers(next).at, 'the call leaving');
		expect(next.last('voice-ice')?.computer).toBeUndefined();
		// Still offered, by nobody they know yet.
		expect(servers(next).computers).toMatchObject([{ id }]);
		expect(program.closed).toBeUndefined();

		// The one before plays on, and shows with the program's key that the computer is theirs.
		const before = await RoomPhone.connect(code, 'player', newKey());
		await before.until(() => before.last('player-view'), 'joining');
		say(before, { type: 'voice-ready' });
		say(before, { type: 'voice-computer', key });
		await before.until(() => servers(before).mine, 'their computer');
		expect(servers(before)).toMatchObject({ mine: { id } });
		expect(servers(before).at).toBeUndefined();
		const { by } = servers(before).computers[0];
		expect(by).toEqual(expect.any(String));

		// Picked again, it is a player's: its person agrees, and it hears nobody's name.
		say(next, { type: 'voice-server', computer: id });
		await before.until(() => servers(before).asked, 'the question');
		const from = program.heard.length;
		say(before, { type: 'voice-server-answer', yes: true });
		await next.until(() => next.last('voice-ice')?.computer, 'the call moving');
		expect(next.last('voice-ice')!.computer).toEqual({ id, by });
		expect(JSON.stringify(program.heard.slice(from))).not.toContain('Ana');
		say(before, { type: 'voice-computer', off: true });
		await next.until(() => !servers(next).computers.length, 'the offer going');
	});

	it('moves nothing by being offered, and everyone sees who offers what', async () => {
		const { host, player, say, connect } = await call();
		const program = await connect();
		const { id } = await host.until(() => servers(host).mine, 'the offer');
		await player.until(() => servers(player).computers.length, 'the list');
		expect(servers(player)).toMatchObject({ computers: [{ id, by: 'storyteller' }] });
		expect(servers(player).mine).toBeUndefined();

		program.say({ type: 'speed', up: 22.5 });
		await player.until(() => servers(player).computers[0].fits, 'its upload');
		await host.until(() => servers(host).mine?.up, 'its speed');
		expect(servers(host).mine).toEqual({ id, up: 22.5 });
		expect(servers(player).computers[0].fits![720]).toBeGreaterThan(12);
		expect(JSON.stringify(servers(player))).not.toContain('22.5');

		// A player can't move the call.
		const from = player.messages.length;
		say(player, { type: 'voice-server', computer: id });
		say(player, { type: 'voice-ready' });
		await player.until(() => since(player, from, 'voice-view'), 'the room hearing them');
		expect(servers(player).at).toBeUndefined();
		expect(program.asked).toEqual([]);
	});

	it('says how many people take none of its upload only to its owner, while it has the call', async () => {
		const { host, player, say, connect } = await call();
		const program = await connect();
		const { id } = await host.until(() => servers(host).mine, 'the offer');
		program.say({ type: 'speed', up: 2 });
		await player.until(() => servers(player).computers[0]?.fits, 'its upload');
		const before = servers(player).computers[0].fits![1080];
		// Nobody is near a computer the call isn't on.
		program.say({ type: 'near', count: 9 });
		say(host, { type: 'voice-server', computer: id });
		await host.until(() => servers(host).at === id, 'the move');
		expect(servers(host).mine?.near).toBeUndefined();
		program.say({ type: 'near', count: 2 });
		await host.until(() => servers(host).mine?.near === 2, 'who is near');
		expect(servers(player).computers[0].fits![1080]).toBeGreaterThan(before);
		expect(JSON.stringify(servers(player))).not.toContain('near');
	});

	it('goes to someone else’s computer only once they agree to that move', async () => {
		const { host, player, say, offer } = await call();
		const { id, program } = await offer(player);
		await host.until(() => servers(host).computers.length, 'the offer');
		const pick = () => say(host, { type: 'voice-server', computer: id });
		pick();
		await player.until(() => servers(player).asked === id, 'the question');
		// Nobody answers for them.
		say(host, { type: 'voice-server-answer', yes: true });
		say(player, { type: 'voice-server-answer', yes: false });
		await host.until(() => !servers(host).asked, 'the no');
		expect(servers(host).at).toBeUndefined();

		pick();
		await player.until(() => servers(player).asked === id, 'the question again');
		say(player, { type: 'voice-server-answer', yes: true });
		await host.until(() => servers(host).at === id, 'the call moving');
		await player.until(() => player.last('voice-ice')?.computer, 'where to connect');
		expect(player.last('voice-ice')).toMatchObject({ computer: { id, mine: true } });
		await host.until(() => host.last('voice-ice')?.computer, 'where to connect');
		expect(host.last('voice-ice')!.computer).not.toHaveProperty('mine');

		// Offered again after they closed it, they are asked again.
		program.close();
		await host.until(() => !servers(host).at, 'the call moving back');
		await offer(player);
		await host.until(() => servers(host).computers.some((one) => !one.away), 'the new offer');
		expect(servers(host)).not.toHaveProperty('at');
	});

	it('goes from one computer to the next in one move', async () => {
		const { host, player, say, move, offer } = await call();
		const first = await move();
		await player.until(() => servers(player).at, 'the first move');
		const { id } = await offer(player);
		const from = player.messages.length;
		say(host, { type: 'voice-server', computer: id });
		await player.until(() => servers(player).asked === id, 'the question');
		say(player, { type: 'voice-server-answer', yes: true });
		await player.until(() => servers(player).at === id, 'the next move');
		await player.until(() => since(player, from, 'voice-ice'), 'where to connect');
		const moves = player.messages.slice(from).filter((m) => m.type === 'voice-ice');
		expect(moves).toEqual([expect.objectContaining({ computer: expect.objectContaining({ id }) })]);
		expect(first.heard.at(-1)).toEqual({ type: 'idle' });
		expect(first.closed).toBeUndefined();
	});

	it('leaves the computer of someone removed from the room', async () => {
		const { host, player, say, offer } = await call();
		const { id, program } = await offer(player);
		say(host, { type: 'voice-server', computer: id });
		await player.until(() => servers(player).asked === id, 'the question');
		say(player, { type: 'voice-server-answer', yes: true });
		await host.until(() => servers(host).at === id, 'the call moving');
		type Mine = { me: { memberId: string } };
		const { memberId } = (player.last('player-view') as unknown as Mine).me;
		host.send({ type: 'remove', memberId });
		await host.until(() => !servers(host).computers.length, 'the offer going');
		expect(servers(host).at).toBeUndefined();
		await vi.waitFor(() => expect(program.closed).toBe(4403));
	});

	it('goes to a program opened again, once the Storyteller chose their own', async () => {
		const { code, host, player, move } = await call();
		await move();
		await player.until(() => servers(player).at, 'the call moving');
		const again = await new Device().post(path(code), {}, withKey(host.key));
		await player.until(() => !servers(player).at, 'the old key letting go');
		expect(servers(player).computers).toMatchObject([{ away: true }]);
		const { key } = (await again.json()) as { key: string };
		await new Device().get(path(code), asProgram(key)).then((a) => a.webSocket!.accept());
		await player.until(() => servers(player).at, 'the call moving there again');
	});

	it('is for whoever is in the room, and a program of this format with its key', async () => {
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

/** Gives the room at `code` our relay, as the live site has. */
async function withRelay(code: string): Promise<void> {
	const servers = [
		{ urls: ['turn:relay.test:3478?transport=udp'], username: 'u', credential: 'c' }
	];
	vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
		if (!String(url).endsWith('/generate-ice-servers')) throw new Error(`asked ${url}`);
		return Response.json({ iceServers: servers });
	});
	const object = testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code));
	await runInDurableObject(object, (room) => {
		const { parts } = room as unknown as { parts: { env: object } };
		parts.env = { ...parts.env, TURN_KEY_ID: 'id', TURN_KEY_SECRET: 'secret' };
	});
}

describe('a game streamed while the program carries the call', () => {
	afterEach(() => void vi.restoreAllMocks());

	/** The game a player streams, with its page open and the call moved to the program. */
	async function streamed({ relay = true } = {}) {
		const parts = await call();
		const { code, host, player, say, move } = parts;
		if (relay) await withRelay(code);
		const seats = [{ seatId: 's1', seatNumber: 1, dead: false }];
		say(host, { type: 'publish', gameId: 'g1', state: { seats, now: { kind: 'day', number: 1 } } });
		say(host, { type: 'stream-allow', on: true });
		await player.until(() => player.last('stream-status')?.on, 'streaming allowed');
		const open = async () => {
			const secret = newKey() + newKey();
			const hash = await sha256Hex(secret);
			const at = player.messages.length;
			say(player, { type: 'stream-start', hash, agreed: true, adult: true, layout: 'table' });
			await player.until(() => since(player, at, 'stream-status'), 'the stream');
			return RoomPhone.connect(code, 'stream', secret);
		};
		const page = await open();
		await page.until(() => page.last('stream-view')?.call === true, 'the call');
		const from = page.messages.length;
		const program = await move();
		await page.until(
			() => page.messages.slice(from).some((m) => m.type === 'stream-view' && m.call === false),
			'the page leaving our servers'
		);
		await page.until(() => page.last('stream-view')?.call === true, 'the call in its new place');
		return { ...parts, open, page, program };
	}

	type Key = { id: number; key: string };
	type Keys = Record<string, { audio?: Key; video?: Key; screen?: Key }>;
	const keysOf = (phone: RoomPhone) =>
		(phone.last('voice-keys') as unknown as { from: Keys } | undefined)?.from ?? {};
	const ownKey = (phone: RoomPhone) =>
		(phone.last('voice-keys') as unknown as { own: { audio: Key; video: Key } }).own;

	/** The Storyteller is in the call and streams what `yes` says; the page is connected. */
	async function onAir(yes = { voice: true, camera: true }) {
		const room = await streamed();
		const { host, page, program, say } = room;
		const tracks = ['mic', 'cam', 'screen'].map((name, i) => {
			const kind = i ? 'video' : 'audio';
			return { mid: String(i), name, kind };
		});
		say(host, { type: 'voice-join', sdp: 'offer', tracks, locked: true });
		await host.until(() => host.last('voice-joined'), 'joining');
		say(host, { type: 'voice-connected' });
		say(page, { type: 'voice-join', locked: true });
		await page.until(() => page.last('voice-joined'), 'the page joining');
		say(host, { type: 'stream-me', ...yes, adult: true });
		await page.until(() => page.last('voice-offer'), 'their voice and camera');
		say(page, { type: 'voice-answer', sdp: 'answer' });
		say(page, { type: 'voice-connected' });
		const [speaker] = Object.keys(keysOf(page));
		/** Every key the page ever had. */
		const had = () =>
			JSON.stringify(page.messages.filter((message) => message.type === 'voice-keys'));
		/** `change` stops both at the program, and the page can open nothing said after it. */
		const stops = async (change: () => void) => {
			const from = host.messages.length;
			const closed = () => program.asked.filter((path) => path.endsWith('/tracks/close')).length;
			const before = closed();
			change();
			await host.until(() => since(host, from, 'voice-keys'), 'new keys');
			await vi.waitFor(() => expect(closed()).toBeGreaterThan(before));
			for (const { key } of Object.values(ownKey(host))) expect(had()).not.toContain(key);
		};
		return { ...room, speaker, had, stops };
	}

	it('sends its page who said yes, locked, through our relay, and nobody else', async () => {
		const { host, page, program, speaker } = await onAir();
		expect(page.last('voice-ice')).toMatchObject({ locked: true });
		expect(JSON.stringify(page.last('voice-ice'))).toContain('turn:relay.test');
		// Their voice and camera, with the keys they lock them with, and never a shared screen.
		expect(keysOf(page)).toEqual({
			[speaker]: { audio: ownKey(host).audio, video: ownKey(host).video }
		});
		expect(
			(page.last('voice-offer')?.tracks as { track: string }[]).map((t) => t.track).sort()
		).toEqual(['cam', 'mic']);
		// The program is told that a page is there, not whose, and none of the keys.
		await vi.waitFor(() => {
			const told = program.heard.findLast((m) => m.type === 'people') as unknown as {
				people: Record<string, string>;
			};
			expect(Object.values(told.people)).toContain('Stream view');
		});
		expect(JSON.stringify(program.heard)).not.toContain(ownKey(host).audio.key);
	});

	it('gives the key to only what they said yes to', async () => {
		const { page, speaker } = await onAir({ voice: true, camera: false });
		expect(Object.keys(keysOf(page)[speaker])).toEqual(['audio']);
	});

	it('stops with new keys when a yes is taken back', async () => {
		const { host, say, stops, page } = await onAir();
		await stops(() => say(host, { type: 'stream-me', voice: false, camera: false, adult: false }));
		expect(keysOf(page)).toEqual({});
	});

	it('stops with new keys at night, and in a private talk', async () => {
		const night = await onAir();
		await night.stops(() => night.say(night.host, { type: 'voice-phase', phase: 'night' }));
		const apart = await onAir();
		const member = await memberId(apart.player.key);
		apart.say(apart.player, { type: 'request', name: 'Ann' });
		apart.say(apart.host, { type: 'seat', memberId: member, seatId: 's1' });
		await apart.stops(() => apart.say(apart.host, { type: 'voice-call', members: [member] }));
	});

	it('stops with new keys when the stream ends, has a new link, or its page goes', async () => {
		const ended = await onAir();
		await ended.stops(() => ended.say(ended.player, { type: 'stream-end' }));
		const linked = await onAir();
		await linked.stops(() => void linked.open());
		await linked.page.until(() => linked.page.last('stream-over'), 'the old link stopping');
		const gone = await onAir();
		await gone.stops(() => gone.page.close());
	});

	it('stops with new keys when an admin ends the stream over a report', async () => {
		const { code, page, stops } = await onAir();
		const { line } = (await reportedStream(testEnv, code))!;
		await stops(() => void endReportedStream(testEnv, line));
		await page.until(() => page.last('stream-over'), 'the page stopping');
	});

	it('goes back to our servers with the call, on a new connection', async () => {
		const { page, program } = await onAir();
		const from = page.messages.length;
		program.close();
		await page.until(
			() => page.messages.slice(from).some((m) => m.type === 'stream-view' && m.call === false),
			'the page leaving that computer'
		);
		await page.until(() => page.last('stream-view')?.call === true, 'the call again');
	});

	it('goes with the call to a player’s computer, whose window names only the stream', async () => {
		const { page, player, host, say, offer, had } = await onAir();
		const { id, program } = await offer(player);
		const from = page.messages.length;
		const before = ownKey(host).audio.key;
		say(host, { type: 'voice-server', computer: id });
		await player.until(() => servers(player).asked === id, 'the question');
		say(player, { type: 'voice-server-answer', yes: true });
		await page.until(
			() => page.messages.slice(from).some((m) => m.type === 'stream-view' && m.call === false),
			'the page leaving the first computer'
		);
		await page.until(() => page.last('stream-view')?.call === true, 'the call in its new place');

		const tracks = [{ mid: '0', name: 'mic', kind: 'audio' }];
		const joined = host.messages.length;
		say(host, { type: 'voice-join', sdp: 'offer', tracks, locked: true });
		await host.until(() => since(host, joined, 'voice-joined'), 'joining again');
		say(host, { type: 'voice-connected' });
		say(page, { type: 'voice-join', locked: true });
		await page.until(() => since(page, from, 'voice-offer'), 'their voice again');
		await vi.waitFor(() => expect(had()).toContain(ownKey(host).audio.key));
		expect(ownKey(host).audio.key).not.toBe(before);
		await vi.waitFor(() => {
			const told = program.heard.findLast((m) => m.type === 'people') as unknown as {
				people: Record<string, string>;
			};
			expect(Object.values(told.people)).toEqual(['Stream view']);
		});
	});

	it('is not sent to a page that can’t open it, or without our relay', async () => {
		const { page, program, say } = await streamed({ relay: false });
		say(page, { type: 'voice-join' });
		await page.until(() => page.last('voice-unavailable'), 'the page being turned away');
		expect(page.last('voice-unavailable')).toMatchObject({ reason: 'no-lock' });
		const from = page.messages.length;
		say(page, { type: 'voice-join', locked: true });
		await page.until(() => since(page, from, 'voice-unavailable'), 'no relay');
		expect(page.last('voice-unavailable')).toMatchObject({ reason: 'not-set-up' });
		expect(page.last('voice-ice')).toBeUndefined();
		expect(program.asked).toEqual([]);
	});
});

describe('a program that drops', () => {
	beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
	afterEach(() => void vi.useRealTimers());

	/** The parts of a room its programs need, and where it was told the call is. */
	async function room() {
		const stored = new Map<string, unknown>();
		const sockets: WebSocket[] = [];
		const waiting: Promise<unknown>[] = [];
		const ctx = {
			storage: {
				get: async (key: string) => stored.get(key),
				put: async (key: string, value: unknown) => void stored.set(key, value),
				delete: async (key: string) => stored.delete(key)
			},
			waitUntil: (step: Promise<unknown>) => void waiting.push(step),
			getWebSockets: () => sockets,
			acceptWebSocket: (ws: WebSocket) => {
				ws.accept();
				sockets.unshift(ws);
			}
		} as unknown as DurableObjectState;
		const state = { hostKeyHash: 'owner', members: [{ memberId: 'ana' }] } as RoomState;
		const moves: ('program' | 'ours')[] = [];
		const calls: CallRoom = {
			ctx,
			load: async () => state,
			moved: () => void moves.push(callHostId(ctx) ? 'program' : 'ours'),
			changed: () => {}
		};
		const { key } = (await offerCallComputer(calls, 'owner'))!;
		const connect = async (own = key) => {
			const request = new Request(`https://room${path('123456')}`, { headers: asProgram(own) });
			const answer = await callHostConnects(calls, request);
			expect(answer?.status).toBe(101);
			return sockets[0];
		};
		const beat = (ws: WebSocket) => callHostSays(calls, ws, '{"type":"beat"}');
		const say = (speaker: string, message: Parameters<typeof computerMessage>[3]) =>
			computerMessage(calls, state, speaker, message);
		const kept = () => stored.get('call-computers') as CallComputers;
		/** The Storyteller's own program, carrying the call. */
		const carrying = async () => {
			const ws = await connect();
			await say('storyteller', { type: 'voice-server', computer: kept().list[0].id });
			return ws;
		};
		return { ctx, calls, moves, connect, carrying, beat, say, kept };
	}

	it('is gone once it falls silent, with everything asked of it', async () => {
		const { ctx, moves, carrying, beat } = await room();
		const ws = await carrying();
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
		const { ctx, calls, moves, carrying, connect, beat } = await room();
		callHostGone(calls, await carrying());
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

	it('leaves the call where it is when the person asked says nothing in time', async () => {
		const { ctx, calls, moves, connect, beat, say, kept } = await room();
		const { key } = (await offerCallComputer(calls, 'ana'))!;
		const ws = await connect(key);
		const id = kept().list.find((one) => one.owner === 'ana')!.id;
		await say('storyteller', { type: 'voice-server', computer: id });
		expect(kept().asked?.id).toBe(id);
		for (let at = 0; at < ASK_MS; at += BEAT_MS) {
			vi.advanceTimersByTime(BEAT_MS);
			beat(ws);
		}
		await vi.waitFor(() => expect(kept().asked).toBeUndefined());
		await say('ana', { type: 'voice-server-answer', yes: true });
		expect(callComputer(ctx)).toBeUndefined();
		expect(moves).toEqual([]);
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
