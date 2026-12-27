/**
 * The programs on people's own computers that can carry the call (plan M197,
 * core/sync/call-host.ts), as the room sees them. Several can be connected, each on a computer
 * its person offered (call-computers.ts), and at most one carries the call. It answers the same
 * requests as Cloudflare's Realtime SFU, over its own socket, so the room asks it through the
 * same class and still decides who gets whose tracks. When the call moves, every device joins
 * again by itself (`callMoved` in room-voice.ts).
 *
 * The program passes on every voice in the call, private talks too, so each device locks what it
 * sends with a key the program never gets (room-voice-locks.ts). Each person is asked before
 * their device connects to someone else's computer (features/voice/CallOnHost.svelte).
 */
import {
	ANSWER_MS,
	parseCallHostSays,
	PROGRAM_SYSTEMS,
	programPath,
	SILENT_MS,
	type CallHostAsk,
	type CallHostIdle,
	type CallHostPeople,
	type ProgramSystem
} from '../src/lib/core/sync/call-host.ts';
import { BRAND } from '../src/lib/core/brand.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import { clientAddress, noStore, text } from './http.ts';
import { giveFile, keepFile } from './kept-files.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';
import { fromWorkflow } from './github-proof.ts';
import { Sfu, sfuOf, type RealtimeEnv } from './realtime-sfu.ts';
import { closeSocket, sendText, type Attachment } from './room-sockets.ts';
import type { Reach } from '../src/lib/core/sync/call-computers.ts';
import type { ScriptView } from '../src/lib/core/sync/room-protocol.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import type { RoomEnv } from './room-env.ts';
import { linkGame } from './room-preview.ts';
import { namesOf } from './room-voice-roster.ts';
import { gameName } from './link-preview.ts';

/** The installers, one for each system, in the BUILD_FILES bucket under `call-host/`. */
const INSTALLERS: Record<ProgramSystem, string> = { windows: 'exe', mac: 'dmg', linux: 'deb' };

/**
 * `/api/call-host/program/<system>`: the program's installer. The workflow that builds it puts it
 * here (.github/workflows/call-host.yml).
 */
export async function handleCallProgram(
	request: Request,
	env: { BUILD_FILES?: R2Bucket },
	url: URL
): Promise<Response | undefined> {
	const system = PROGRAM_SYSTEMS.find((one) => programPath(one) === url.pathname);
	if (!system) return undefined;
	const key = `call-host/${INSTALLERS[system]}`;
	if (request.method === 'PUT') {
		if (!env.BUILD_FILES) return text('Nothing to keep', 400);
		if (!(await fromWorkflow(request, 'call-host.yml', url.origin)))
			return text('Not allowed', 403);
		await keepFile(env.BUILD_FILES, key, await request.arrayBuffer());
		return new Response(null, { status: 204 });
	}
	return giveFile(request, env.BUILD_FILES, key, `${BRAND.fileSlug}-host.${INSTALLERS[system]}`);
}

export const CALL_HOST_ROUTE = /^\/api\/room\/([^/]+)\/call-host$/;
const TAG = 'call-host';

type Program = Extract<Attachment, { role: 'call-host' }>;

export const bearer = (request: Request) =>
	request.headers.get('Authorization')?.match(/^Bearer (\S{16,200})$/)?.[1];

/**
 * `/api/room/<code>/call-host`. With the key someone is in the room with, POST makes the
 * key their program connects with (an older one stops working); with that key, GET is the
 * program's own socket. Undefined for other paths.
 */
export async function handleCallHost(
	request: Request,
	env: RoomEnv & LimitsEnv,
	url: URL
): Promise<Response | undefined> {
	const match = url.pathname.match(CALL_HOST_ROUTE);
	if (!match) return undefined;
	const code = normaliseRoomCode(match[1]);
	const key = bearer(request);
	if (!code || !key) return text('Bad request', 400);
	if (!(await allowed(env, env.ROOM_JOINS, clientAddress(request))))
		return text('Too many tries', 429);
	const room = env.ROOMS.get(env.ROOMS.idFromName(code));
	if (request.method === 'GET') return room.fetch(request);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	const made = await room.offerComputer(await sha256Hex(key));
	return made === undefined ? text('Not found', 404) : Response.json(made, { headers: noStore });
}

interface CallParts {
	ctx: DurableObjectState;
	env: RealtimeEnv;
}

/** The room, as its programs need it. */
export interface CallRoom {
	ctx: DurableObjectState;
	load(): Promise<RoomState | undefined>;
	/** The call moved: every device joins again. */
	moved(): void;
	/** A program came, went or measured its upload. */
	changed(): void;
}

/** What the room still waits to hear from a program, and what it told it. */
interface Connected {
	sfu: Sfu;
	next: number;
	waiting: Map<number, (answer: { status: number; body: unknown }) => void>;
	/** The room was told that the call moved to it. */
	told?: true;
	silent?: ReturnType<typeof setTimeout>;
	/** Who it was last told is in the call. */
	people?: string;
}

const known = new WeakMap<WebSocket, Connected>();
const gone = new WeakSet<WebSocket>();

const programOn = (ws: WebSocket): Program | undefined => {
	const who = ws.deserializeAttachment() as Attachment | null;
	return who?.role === 'call-host' ? who : undefined;
};

/** Keeps `more` with a program's socket, through the room's sleep. */
function note(ws: WebSocket, more: Partial<Program>): void {
	const who = programOn(ws);
	if (who) ws.serializeAttachment({ ...who, ...more } satisfies Attachment);
}

/** The sockets of the programs connected now, by the computer each is on. */
export function programsIn(ctx: DurableObjectState): Map<string, WebSocket> {
	const open = ctx.getWebSockets(TAG).filter((ws) => ws.readyState === WebSocket.OPEN);
	return new Map(
		open.flatMap((ws) => {
			const who = programOn(ws);
			return who && !gone.has(ws) ? [[who.computer, ws] as const] : [];
		})
	);
}

const reachOf = (ws: WebSocket): Reach => {
	const { up, near } = programOn(ws) ?? {};
	return { up, near };
};

/** What each computer connected now can carry, as its program said. */
export const reachesIn = (ctx: DurableObjectState): Map<string, Reach> =>
	new Map([...programsIn(ctx)].map(([computer, ws]) => [computer, reachOf(ws)]));

function connected(ws: WebSocket): Connected {
	const before = known.get(ws);
	if (before) return before;
	const waiting: Connected['waiting'] = new Map();
	const program: Connected = { next: 1, waiting, sfu: new Sfu(TAG, '', ask) };
	known.set(ws, program);
	return program;

	function ask(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
		const id = program.next++;
		return new Promise((resolve, reject) => {
			const late = setTimeout(() => {
				waiting.delete(id);
				reject(new Error('The program did not answer'));
			}, ANSWER_MS);
			waiting.set(id, ({ status, body }) => {
				clearTimeout(late);
				waiting.delete(id);
				resolve(Response.json(body, { status }));
			});
			const message: CallHostAsk = {
				type: 'ask',
				id,
				method: init?.method ?? 'GET',
				path: String(input).split(`/apps/${TAG}`)[1],
				body: typeof init?.body === 'string' ? JSON.parse(init.body) : {}
			};
			sendText(ws, JSON.stringify(message));
		});
	}
}

const carries = ({ from }: Program): boolean => from !== undefined && Date.now() >= from;

/** The socket of the program that carries the call now. */
const carrier = (ctx: DurableObjectState): WebSocket | undefined =>
	[...programsIn(ctx).values()].find((ws) => carries(programOn(ws)!));

/** The id of the program that carries the call now; undefined while our servers do. */
export function callHostId(ctx: DurableObjectState): string | undefined {
	const ws = carrier(ctx);
	return ws && programOn(ws)?.id;
}

/** What the computer that carries the call now can; undefined while our servers do. */
export function callReach(ctx: DurableObjectState): Reach | undefined {
	const ws = carrier(ctx);
	return ws && reachOf(ws);
}

/** The computer that carries the call now, by the id everyone knows it by. */
export function callComputer(ctx: DurableObjectState): string | undefined {
	const ws = carrier(ctx);
	return ws && programOn(ws)?.computer;
}

/** What carries the call now: a program, or our call service where there is one. */
export function callSfu({ ctx, env }: CallParts) {
	const ws = carrier(ctx);
	return ws ? connected(ws).sfu : sfuOf(env);
}

/**
 * The call is on `computer` from now on, or on our servers with none. From one computer to the
 * next it moves once, with no stop at our servers between.
 */
export function carryOn(room: CallRoom, computer: string | undefined): void {
	const before = carrier(room.ctx);
	for (const [id, ws] of programsIn(room.ctx)) {
		const who = programOn(ws)!;
		if (id === computer) {
			// One that is back after a drop still waits until it has stayed a while.
			if (who.from === undefined) note(ws, { from: Date.now() });
		} else if (who.from !== undefined) {
			note(ws, { from: undefined, near: undefined });
			const program = connected(ws);
			delete program.told;
			delete program.people;
			sendText(ws, JSON.stringify({ type: 'idle' } satisfies CallHostIdle));
		}
	}
	const now = carrier(room.ctx);
	if (now === before) return;
	if (now) connected(now).told = true;
	room.moved();
}

/**
 * Tells the program's window who is in the call, when that changed. Only whoever runs the room is
 * told which connection is whose (`named`): the program sees who gets whose voice, so on a
 * player's computer the names would say who is in a private talk.
 */
export async function tellCallHost(
	ctx: DurableObjectState,
	room: RoomState,
	pubs: Record<string, { sessionId: string }>,
	/** The pages the game is streamed through (room-stream.ts): not who streams. */
	pages: Record<string, { sessionId: string }>,
	named: boolean
): Promise<void> {
	const ws = carrier(ctx);
	if (!ws) return;
	const program = connected(ws);
	// The script's name says more than the game's, where there is one.
	const script = room.party ? undefined : await ctx.storage.get<ScriptView>('script');
	const link = await linkGame(ctx.storage, room);
	const names = namesOf(room);
	const streams = Object.values(pages).map(({ sessionId }) => [sessionId, 'Stream view']);
	const people: CallHostPeople = {
		type: 'people',
		game: script?.script.meta?.name || link?.name || (link?.id && gameName(link.id)),
		people: Object.fromEntries([
			...Object.entries(named ? pubs : {}).map(([speaker, { sessionId }]) => [
				sessionId,
				names[speaker] ?? ''
			]),
			...streams
		])
	};
	const said = JSON.stringify(people);
	if (said === program.people) return;
	program.people = said;
	sendText(ws, said);
}

/** Closes a program's socket for good: 4403 tells it not to come back. */
export function letGo(room: CallRoom, ws: WebSocket, reason: string): void {
	closeSocket(ws, 4403, reason);
	callHostGone(room, ws);
}

/** A program connects: it is on `computer`, and carries the call from the time `from` on. */
export function acceptProgram(room: CallRoom, computer: string, from?: number): Response {
	const before = programsIn(room.ctx).get(computer);
	if (before) letGo(room, before, 'Connected again');
	const [client, server] = Object.values(new WebSocketPair());
	room.ctx.acceptWebSocket(server, [TAG]);
	const who: Program = {
		role: 'call-host',
		id: crypto.randomUUID(),
		computer,
		...(from !== undefined && { from })
	};
	server.serializeAttachment(who satisfies Attachment);
	heard(room, server);
	return new Response(null, { status: 101, webSocket: client });
}

/** The program is there: it may carry the call from now on, and is gone once it falls silent. */
function heard(room: CallRoom, ws: WebSocket): void {
	const program = connected(ws);
	clearTimeout(program.silent ?? null);
	program.silent = setTimeout(() => {
		// Closed at our end now: a computer that fell asleep never says so.
		closeSocket(ws, 4408, 'Silent');
		callHostGone(room, ws);
	}, SILENT_MS);
	if (program.told || carrier(room.ctx) !== ws) return;
	program.told = true;
	room.moved();
	room.changed();
}

/** A message on a program's socket; false when `ws` is another kind of device's. */
export function callHostSays(room: CallRoom, ws: WebSocket, raw: string | ArrayBuffer): boolean {
	if (!programOn(ws)) return false;
	const said = typeof raw === 'string' ? parseCallHostSays(raw) : null;
	if (!said || gone.has(ws)) return true;
	heard(room, ws);
	if (said.type === 'answer') connected(ws).waiting.get(said.id)?.(said);
	if (said.type === 'speed') {
		note(ws, { up: said.up });
		room.changed();
	}
	// Said of a call it carries: one that left it meanwhile has nobody near it.
	if (said.type === 'near' && carrier(room.ctx) === ws) {
		note(ws, { near: said.count });
		room.changed();
	}
	return true;
}

/** A program's socket closed; false when `ws` is another kind of device's. */
export function callHostGone(room: CallRoom, ws: WebSocket): boolean {
	const who = programOn(ws);
	if (!who) return false;
	if (gone.has(ws)) return true;
	gone.add(ws);
	closeSocket(ws, 1000, 'Gone');
	const program = known.get(ws);
	clearTimeout(program?.silent ?? null);
	// 410, as our call service answers for a session that has ended.
	for (const answer of [...(program?.waiting.values() ?? [])]) answer({ status: 410, body: {} });
	if (program ? program.told : carries(who)) room.moved();
	room.changed();
	return true;
}
