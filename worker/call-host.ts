/**
 * The program on the Storyteller's own computer that carries the call (plan M197,
 * core/sync/call-host.ts), as the room sees it. It answers the same requests as Cloudflare's
 * Realtime SFU, over its own socket, so the room asks it through the same class and still decides
 * who gets whose tracks. When it goes, the call moves to Cloudflare and every device joins again
 * by itself (`callMoved` in room-voice.ts).
 *
 * The program passes on every voice in the call, private talks too, so each device locks what it
 * sends with a key the program never gets (room-voice-locks.ts). Only admins can have a program
 * until players can see and choose whether their call runs on one (`handleCallHost`).
 */
import {
	ANSWER_MS,
	CALL_HOST_FORMAT,
	CALL_HOST_FORMAT_HEADER,
	parseCallHostSays,
	PROGRAM_SYSTEMS,
	programPath,
	SILENT_MS,
	STEADY_MS,
	type CallHostAsk,
	type CallHostPeople,
	type CallHostTest,
	type ProgramSystem
} from '../src/lib/core/sync/call-host.ts';
import { BRAND } from '../src/lib/core/brand.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { normaliseRoomCode } from '../src/lib/core/sync/room-code.ts';
import type { AccountEnv } from './account/objects.ts';
import { getUser } from './account/routes.ts';
import { isAdmin, type AdminsEnv } from './admins.ts';
import { clientAddress, noStore, text } from './http.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';
import type {
	VoiceClientMessage,
	VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import { fromWorkflow } from './github-proof.ts';
import { iceServers, Sfu, sfuOf, type RealtimeEnv } from './realtime-sfu.ts';
import { voiceBudget } from './voice-budget.ts';
import { closeSocket, sendText, type Attachment } from './room-sockets.ts';
import type { ScriptView, ServerMessage } from '../src/lib/core/sync/room-protocol.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import type { RoomEnv } from './room-env.ts';
import { linkGame } from './room-preview.ts';
import { namesOf } from './room-voice-roster.ts';
import { gameName } from './link-preview.ts';

/** The installers, one for each system, in the BUILD_FILES bucket under `call-host/`. */
const INSTALLERS: Record<ProgramSystem, string> = { windows: 'exe', mac: 'dmg', linux: 'deb' };

/**
 * `/api/call-host/program/<system>`: the program's installer, for admins until it is signed. The
 * workflow that builds it puts it here (.github/workflows/call-host.yml).
 */
export async function handleCallProgram(
	request: Request,
	env: AccountEnv & AdminsEnv & { BUILD_FILES?: R2Bucket },
	url: URL
): Promise<Response | undefined> {
	const system = PROGRAM_SYSTEMS.find((one) => programPath(one) === url.pathname);
	if (!system) return undefined;
	const key = `call-host/${INSTALLERS[system]}`;
	if (request.method === 'PUT') {
		if (!env.BUILD_FILES || !request.body) return text('Nothing to keep', 400);
		if (!(await fromWorkflow(request, 'call-host.yml', url.origin)))
			return text('Not allowed', 403);
		await env.BUILD_FILES.put(key, request.body);
		return new Response(null, { status: 204 });
	}
	if (request.method !== 'GET' && request.method !== 'HEAD') return text('Method not allowed', 405);
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	const name = `${BRAND.fileSlug}-host.${INSTALLERS[system]}`;
	const file = await env.BUILD_FILES?.get(key);
	if (!file) return text('Not found', 404);
	return new Response(file.body, {
		headers: {
			...noStore,
			'Content-Type': 'application/octet-stream',
			'Content-Disposition': `attachment; filename="${name}"`
		}
	});
}

const ROUTE = /^\/api\/room\/([^/]+)\/call-host$/;
const TAG = 'call-host';
/** Where a room keeps the hash of its program's key. */
const KEY = 'call-host';

interface StoredKey {
	hash: string;
	/** A program has connected with it. */
	used?: true;
	/** The Storyteller chose the program for the call, so it goes there whenever one is open. */
	on?: true;
}

type Program = Extract<Attachment, { role: 'call-host' }>;

const bearer = (request: Request) =>
	request.headers.get('Authorization')?.match(/^Bearer (\S{16,200})$/)?.[1];

/**
 * `/api/room/<code>/call-host`. With the room's host key, POST makes the key the Storyteller's
 * program connects with (an older one stops working); with that key, GET is the program's own
 * socket. Undefined for other paths.
 */
export async function handleCallHost(
	request: Request,
	env: RoomEnv & AccountEnv & AdminsEnv & LimitsEnv,
	url: URL
): Promise<Response | undefined> {
	const match = url.pathname.match(ROUTE);
	if (!match) return undefined;
	const code = normaliseRoomCode(match[1]);
	const key = bearer(request);
	if (!code || !key) return text('Bad request', 400);
	if (!(await allowed(env, env.ROOM_JOINS, clientAddress(request))))
		return text('Too many tries', 429);
	const room = env.ROOMS.get(env.ROOMS.idFromName(code));
	if (request.method === 'GET') return room.fetch(request);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	const made = await room.callHostKey(await sha256Hex(key));
	return made === undefined ? text('Not found', 404) : Response.json(made, { headers: noStore });
}

interface CallParts {
	ctx: DurableObjectState;
	env: RealtimeEnv;
}

/** The program connected to a room now, and what the room still waits to hear from it. */
interface Connected {
	ws: WebSocket;
	sfu: Sfu;
	next: number;
	waiting: Map<number, (answer: { status: number; body: unknown }) => void>;
	/** The room was told that the call moved to it. */
	told?: true;
	silent?: ReturnType<typeof setTimeout>;
	/** Who it was last told is in the call. */
	people?: string;
}

const programs = new WeakMap<DurableObjectState, Connected>();

const programOn = (ws: WebSocket): Program | undefined => {
	const who = ws.deserializeAttachment() as Attachment | null;
	return who?.role === 'call-host' ? who : undefined;
};

function connected(ctx: DurableObjectState): Connected | undefined {
	const ws = ctx.getWebSockets(TAG).find((socket) => socket.readyState === WebSocket.OPEN);
	if (!ws) return undefined;
	const known = programs.get(ctx);
	if (known?.ws === ws) return known;
	const waiting: Connected['waiting'] = new Map();
	const program: Connected = { ws, next: 1, waiting, sfu: new Sfu(TAG, '', ask) };
	programs.set(ctx, program);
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
			sendText(program.ws, JSON.stringify(message));
		});
	}
}

/** The id of the program that carries the call now; undefined while our servers do. */
export function callHostId(ctx: DurableObjectState): string | undefined {
	const program = connected(ctx);
	const who = program && programOn(program.ws);
	return who?.from !== undefined && Date.now() >= who.from ? who.id : undefined;
}

/** What carries the call now: the Storyteller's program, or our call service where there is one. */
export function callSfu({ ctx, env }: CallParts) {
	return callHostId(ctx) ? connected(ctx)?.sfu : sfuOf(env);
}

/** Tells the program's window who is in the call, when that changed. */
export async function tellCallHost(
	ctx: DurableObjectState,
	room: RoomState,
	pubs: Record<string, { sessionId: string }>
): Promise<void> {
	const program = callHostId(ctx) && connected(ctx);
	if (!program) return;
	// The script's name says more than the game's, where there is one.
	const script = room.party ? undefined : await ctx.storage.get<ScriptView>('script');
	const link = await linkGame(ctx.storage, room);
	const names = namesOf(room);
	const people: CallHostPeople = {
		type: 'people',
		game: script?.script.meta?.name || link?.name || (link?.id && gameName(link.id)),
		people: Object.fromEntries(
			Object.entries(pubs).map(([speaker, { sessionId }]) => [sessionId, names[speaker] ?? ''])
		)
	};
	const said = JSON.stringify(people);
	if (said === program.people) return;
	program.people = said;
	sendText(program.ws, said);
}

/** What a device that wants the call hears first: where to connect, or that there is no call here. */
export async function callReady(call: CallParts): Promise<VoiceServerMessage> {
	// With no call service, room chat still works, and so does what the Storyteller held.
	if (!callSfu(call)) return { type: 'voice-unavailable', reason: 'not-set-up' };
	const locked = callHostId(call.ctx) !== undefined && { locked: true as const };
	return { type: 'voice-ice', iceServers: await iceServers(call.env), ...locked };
}

/** This month's data limit, which a call on the Storyteller's own computer doesn't use up. */
export async function budgetOf({ ctx, env }: CallParts): ReturnType<typeof voiceBudget> {
	const budget = await voiceBudget(env);
	return callHostId(ctx) ? { ...budget, level: 'ok' } : budget;
}

/** A new key for the program; one connected with the old key is let go. */
export async function newCallHostKey(
	ctx: DurableObjectState,
	moved: () => void
): Promise<{ key: string }> {
	const key = crypto.randomUUID() + crypto.randomUUID();
	const kept = await ctx.storage.get<StoredKey>(KEY);
	const hash = await sha256Hex(key);
	await ctx.storage.put<StoredKey>(KEY, { hash, ...(kept?.on && { on: true }) });
	letGo(ctx, 'Another key was made', moved);
	return { key };
}

/** The Storyteller moves the call to their program or back, or wants its upload tested again. */
export async function programAsked(
	ctx: DurableObjectState,
	{ on, test }: Extract<VoiceClientMessage, { type: 'voice-program' }>,
	moved: () => void
): Promise<void> {
	if (on === false) {
		await ctx.storage.delete(KEY);
		letGo(ctx, 'Moved to our servers', moved);
	}
	const kept = await ctx.storage.get<StoredKey>(KEY);
	const program = connected(ctx);
	if (on && kept && !kept.on) {
		await ctx.storage.put<StoredKey>(KEY, { ...kept, on: true });
		if (program) {
			noteProgram(program.ws, { from: Date.now() });
			heard(ctx, moved);
		}
	}
	if (test && program)
		sendText(program.ws, JSON.stringify({ type: 'speed' } satisfies CallHostTest));
	await tellStoryteller(ctx);
}

/** Keeps `more` with the program's socket, through the room's sleep. */
function noteProgram(ws: WebSocket, more: Partial<Program>): void {
	const who = programOn(ws);
	if (who) ws.serializeAttachment({ ...who, ...more } satisfies Attachment);
}

/** Tells the device that runs the room about its program, for Change call. */
async function tellStoryteller(ctx: DurableObjectState): Promise<void> {
	const kept = await ctx.storage.get<StoredKey>(KEY);
	const ws = connected(ctx)?.ws;
	const up = ws && programOn(ws)?.up;
	const message: ServerMessage = {
		type: 'call-program',
		open: ws !== undefined,
		on: kept?.on === true,
		...(up !== undefined && { up })
	};
	for (const socket of ctx.getWebSockets()) {
		const who = socket.deserializeAttachment() as Attachment | null;
		if (who?.role === 'host') sendText(socket, JSON.stringify(message));
	}
}

/** Closes the program's socket for good: 4403 tells it not to come back. */
function letGo(ctx: DurableObjectState, reason: string, moved: () => void): void {
	for (const ws of ctx.getWebSockets(TAG)) {
		closeSocket(ws, 4403, reason);
		callHostGone(ctx, ws, moved);
	}
}

/** The program connecting with its key; undefined for a request that isn't its. */
export async function callHostConnects(
	ctx: DurableObjectState,
	request: Request,
	moved: () => void
): Promise<Response | undefined> {
	if (!ROUTE.test(new URL(request.url).pathname)) return undefined;
	if (request.headers.get('Upgrade') !== 'websocket') return text('Not found', 404);
	const key = bearer(request);
	const kept = await ctx.storage.get<StoredKey>(KEY);
	if (!key || !kept || kept.hash !== (await sha256Hex(key))) return text('Wrong key', 403);
	if (request.headers.get(CALL_HOST_FORMAT_HEADER) !== String(CALL_HOST_FORMAT))
		return text('Update the program', 426);
	letGo(ctx, 'Connected again', moved);
	const [client, server] = Object.values(new WebSocketPair());
	ctx.acceptWebSocket(server, [TAG]);
	// Back after a drop, it waits: a connection that comes and goes would move everyone each time.
	const from = kept.on && { from: Date.now() + (kept.used ? STEADY_MS : 0) };
	const who: Program = { role: 'call-host', id: crypto.randomUUID(), ...from };
	server.serializeAttachment(who satisfies Attachment);
	if (!kept.used) await ctx.storage.put<StoredKey>(KEY, { ...kept, used: true });
	heard(ctx, moved);
	await tellStoryteller(ctx);
	return new Response(null, { status: 101, webSocket: client });
}

/** The program is there: it may carry the call from now on, and is gone once it falls silent. */
function heard(ctx: DurableObjectState, moved: () => void): void {
	const program = connected(ctx);
	if (!program) return;
	clearTimeout(program.silent ?? null);
	program.silent = setTimeout(() => {
		// Closed at our end now: a computer that fell asleep never says so.
		closeSocket(program.ws, 4408, 'Silent');
		callHostGone(ctx, program.ws, moved);
	}, SILENT_MS);
	if (program.told || !callHostId(ctx)) return;
	program.told = true;
	moved();
}

/** A message on the program's socket; false when `ws` is another kind of device's. */
export function callHostSays(
	ctx: DurableObjectState,
	ws: WebSocket,
	raw: string | ArrayBuffer,
	moved: () => void
): boolean {
	if (!programOn(ws)) return false;
	const said = typeof raw === 'string' ? parseCallHostSays(raw) : null;
	if (!said || connected(ctx)?.ws !== ws) return true;
	heard(ctx, moved);
	if (said.type === 'answer') programs.get(ctx)?.waiting.get(said.id)?.(said);
	if (said.type === 'speed') {
		noteProgram(ws, { up: said.up });
		ctx.waitUntil(tellStoryteller(ctx));
	}
	return true;
}

/** The program's socket closed; false when `ws` is another kind of device's. */
export function callHostGone(ctx: DurableObjectState, ws: WebSocket, moved: () => void): boolean {
	if (!programOn(ws)) return false;
	const program = programs.get(ctx);
	if (program?.ws !== ws) return true;
	closeSocket(ws, 1000, 'Gone');
	clearTimeout(program.silent ?? null);
	programs.delete(ctx);
	// 410, as our call service answers for a session that has ended.
	for (const answer of [...program.waiting.values()]) answer({ status: 410, body: {} });
	if (program.told) moved();
	ctx.waitUntil(tellStoryteller(ctx));
	return true;
}
