/**
 * The computers people offered this room for its call (core/sync/call-computers.ts), as the room
 * keeps them: who may offer one, who picks, who agrees, and what each device hears of it. Their
 * programs' connections are call-host.ts.
 */
import {
	answerPick,
	computerOf,
	dropComputer,
	expire,
	expiresAt,
	newStoryteller,
	NO_COMPUTERS,
	offerComputer,
	pickComputer,
	serversFor,
	takeOver,
	type CallComputers
} from '../src/lib/core/sync/call-computers.ts';
import {
	CALL_HOST_FORMAT,
	CALL_HOST_FORMAT_HEADER,
	STEADY_MS
} from '../src/lib/core/sync/call-host.ts';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import type {
	VoiceClientMessage,
	VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import { storytellerId } from '../src/lib/core/sync/room-storytellers.ts';
import { coStoryteller, isStoryteller, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import {
	acceptProgram,
	bearer,
	CALL_HOST_ROUTE,
	callComputer,
	callSfu,
	carryOn,
	letGo,
	programsIn,
	tellCallHost,
	reachesIn,
	type CallRoom
} from './call-host.ts';
import { loadPages } from './room-stream.ts';
import { text } from './http.ts';
import type { AccountEnv } from './account/objects.ts';
import { iceServers, type RealtimeEnv } from './realtime-sfu.ts';
import { send, voiceSockets } from './room-voice-sockets.ts';

const KEY = 'call-computers';

const load = async (ctx: DurableObjectState): Promise<CallComputers> =>
	expire((await ctx.storage.get<CallComputers>(KEY)) ?? NO_COMPUTERS, Date.now());

/** Takes one step, keeps it, and lets the call and everyone's list follow. */
async function step(
	room: CallRoom,
	take: (all: CallComputers) => CallComputers
): Promise<CallComputers> {
	const next = take(await load(room.ctx));
	await room.ctx.storage.put<CallComputers>(KEY, next);
	// Moved before a program goes, so that the call leaves it once, for the right place.
	carryOn(room, next.picked);
	for (const [id, ws] of programsIn(room.ctx))
		if (!next.list.some((one) => one.id === id)) letGo(room, ws, 'Not offered any more');
	waitForPeople(room, next);
	await tellServers(room);
	return next;
}

const waits = new WeakMap<DurableObjectState, ReturnType<typeof setTimeout>>();

/** No answer in time is a no, an offer nobody came back for goes, and everyone's list says so. */
function waitForPeople(room: CallRoom, all: CallComputers): void {
	clearTimeout(waits.get(room.ctx) ?? null);
	waits.delete(room.ctx);
	const until = expiresAt(all);
	if (until === Infinity) return;
	const late = () => room.ctx.waitUntil(step(room, (now) => now));
	waits.set(room.ctx, setTimeout(late, until - Date.now()));
}

/** Who a computer's owner is in the call; undefined for someone who isn't in the room now. */
const speakerIn = (room: RoomState) => (owner: string) =>
	owner === room.hostKeyHash
		? STORYTELLER
		: room.coStorytellers?.some(({ keyHash }) => storytellerId(keyHash) === owner)
			? coStoryteller(owner)
			: room.members.some((m) => m.memberId === owner)
				? owner
				: undefined;

const ownerOf = (room: RoomState, speaker: string) =>
	speaker === STORYTELLER
		? room.hostKeyHash
		: (room.coStorytellers
				?.map(({ keyHash }) => storytellerId(keyHash))
				.find((id) => coStoryteller(id) === speaker) ?? speaker);

/** Tells every device in the call, or just `only`, where the call can run. */
export async function tellServers(room: CallRoom, only?: WebSocket): Promise<void> {
	const state = await room.load();
	if (!state) return;
	const all = await load(room.ctx);
	const [reaches, at] = [reachesIn(room.ctx), callComputer(room.ctx)];
	for (const { ws, speaker } of voiceSockets(room.ctx)) {
		if (only && ws !== only) continue;
		const to = { owner: ownerOf(state, speaker), speakerOf: speakerIn(state) };
		send(ws, { type: 'voice-servers', ...serversFor(all, reaches, at, to) });
	}
}

/** Someone joined, left, was removed or runs the room now: a computer goes with its owner. */
export async function computersFollow(room: CallRoom, state: RoomState): Promise<void> {
	const all = await load(room.ctx);
	if (!all.list.length) return;
	const here = speakerIn(state);
	const follow = (now: CallComputers) =>
		now.list
			.filter(({ owner, host }) => !host && here(owner) === undefined)
			.reduce(
				(rest, { id }) => dropComputer(rest, id),
				newStoryteller(now, state.hostKeyHash, Date.now())
			);
	if (follow(all) === all) return tellServers(room);
	await step(room, follow);
}

/**
 * A new key for the program of whoever holds the room's own key, or a member's: with it their
 * computer is offered. A program connected with the old key is let go.
 */
export async function offerCallComputer(
	room: CallRoom,
	keyHash: string
): Promise<{ key: string } | undefined> {
	const state = await room.load();
	if (!state) return undefined;
	const runs = keyHash === state.hostKeyHash;
	const owner = runs ? keyHash : keyHash.slice(0, 24);
	if (!runs && speakerIn(state)(owner) === undefined) return undefined;
	const key = crypto.randomUUID() + crypto.randomUUID();
	const [hash, named] = await Promise.all([sha256Hex(key), sha256Hex(`call-computer ${owner}`)]);
	const next = await step(room, (all) =>
		offerComputer(all, {
			id: named.slice(0, 16),
			owner,
			hash,
			...(runs && { host: true as const })
		})
	);
	const before = programsIn(room.ctx).get(computerOf(next, owner)!.id);
	if (before) letGo(room, before, 'Another key was made');
	return { key };
}

/** A program connecting with its key; undefined for a request that isn't its. */
export async function callHostConnects(
	room: CallRoom,
	request: Request
): Promise<Response | undefined> {
	if (!CALL_HOST_ROUTE.test(new URL(request.url).pathname)) return undefined;
	if (request.headers.get('Upgrade') !== 'websocket') return text('Not found', 404);
	const key = bearer(request);
	const hash = key && (await sha256Hex(key));
	const all = await load(room.ctx);
	const computer = all.list.find((one) => one.hash === hash);
	if (!computer) return text('Wrong key', 403);
	if (request.headers.get(CALL_HOST_FORMAT_HEADER) !== String(CALL_HOST_FORMAT))
		return text('Update the program', 426);
	if (!computer.used) {
		const list = all.list.map((one) => (one === computer ? { ...one, used: true as const } : one));
		await room.ctx.storage.put<CallComputers>(KEY, { ...all, list });
	}
	// Back after a drop, it waits: a connection that comes and goes would move everyone each time.
	const from = Date.now() + (computer.used ? STEADY_MS : 0);
	const answer = acceptProgram(room, computer.id, all.picked === computer.id ? from : undefined);
	await tellServers(room);
	return answer;
}

type ComputerMessage = Extract<
	VoiceClientMessage,
	{ type: 'voice-server' | 'voice-server-answer' | 'voice-computer' }
>;

export const isComputerMessage = (message: VoiceClientMessage): message is ComputerMessage =>
	['voice-server', 'voice-server-answer', 'voice-computer'].includes(message.type);

/** The Storyteller picks where the call runs, or someone answers for their own computer. */
export async function computerMessage(
	room: CallRoom,
	state: RoomState,
	speaker: string,
	message: ComputerMessage
): Promise<void> {
	const owner = ownerOf(state, speaker);
	const now = Date.now();
	if (message.type === 'voice-server')
		return void (await step(room, (all) => pickComputer(all, message.computer, owner, now)));
	if (message.type === 'voice-server-answer')
		return void (await step(room, (all) => answerPick(all, owner, message.yes, now)));
	const { key, off } = message;
	const hash = key && (await sha256Hex(key));
	await step(room, (before) => {
		const mine = hash ? takeOver(before, hash, owner, isStoryteller(speaker)) : before;
		const own = computerOf(mine, owner);
		return off && own ? dropComputer(mine, own.id) : mine;
	});
}

/** Tells the program that carries the call who is in it, by name only for whoever runs the room. */
export async function tellProgram(
	ctx: DurableObjectState,
	room: RoomState,
	pubs: Record<string, { sessionId: string }>
): Promise<void> {
	const id = callComputer(ctx);
	if (id === undefined) return;
	const owner = (await load(ctx)).list.find((one) => one.id === id)?.owner;
	const pages = (await loadPages(ctx)).pubs;
	await tellCallHost(ctx, room, pubs, pages, owner === room.hostKeyHash);
}

/** What a device that wants the call hears first: where to connect, or that there is no call here. */
export async function callReady(
	call: { ctx: DurableObjectState; env: RealtimeEnv & AccountEnv },
	room: RoomState
): Promise<(speaker: string) => VoiceServerMessage> {
	// With no call service, room chat still works, and so does what the Storyteller held.
	if (!callSfu(call)) return () => ({ type: 'voice-unavailable', reason: 'not-set-up' });
	const ice = { type: 'voice-ice' as const, iceServers: await iceServers(call.env) };
	const id = callComputer(call.ctx);
	if (id === undefined) return () => ice;
	const owner = (await load(call.ctx)).list.find((one) => one.id === id)?.owner;
	const by = owner && speakerIn(room)(owner);
	return (speaker) => {
		const mine = owner === ownerOf(room, speaker) && { mine: true as const };
		return { ...ice, locked: true, computer: { id, ...(by && { by }), ...mine } };
	};
}
