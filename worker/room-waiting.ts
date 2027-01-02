/**
 * The waiting room (core/sync/room-waiting.ts), as devices reach it: who waits at the door, the
 * Storyteller letting them in or turning them away, and the call the people waiting have.
 *
 * That call is the room's own call code (room-voice.ts) run on a room made of the people waiting
 * (`callOf`): their sockets only, and storage keys of its own. Neither call can reach the other,
 * so nobody waiting hears or reads the room, nor the room them.
 */
import { runsRoom } from '../src/lib/core/sync/room-storytellers.ts';
import { sha256Hex as sha256 } from '../src/lib/core/codes/hash.ts';
import { parseVoiceMessage, storytellerOnly } from '../src/lib/core/sync/room-voice-protocol.ts';
import {
	askEveryone,
	blockWaiting,
	changeWaiting,
	dropWaiting,
	isWaiting,
	letIn,
	putWaiting,
	setListed,
	setLook,
	setName,
	setWaitingRoom,
	waitingAsRoom,
	waitingHostView,
	waitingOn,
	waitingView,
	WAITING_PROTOCOL,
	type ClientMessage,
	type RoomState,
	type ScriptView,
	type WaitingGame,
	type WaitingHostMessage
} from '../src/lib/core/sync/room.ts';
import { rulesetOf } from '../src/lib/core/data/ruleset/index.ts';
import { waitingCall } from '../src/lib/core/sync/room-waiting.ts';
import {
	closeSocket,
	presentMembers,
	refuse,
	refuseRemoved,
	sendText,
	type Attachment
} from './room-sockets.ts';
import {
	adultsInside,
	LISTING_KEY,
	tellNowPublic,
	WAS_LISTED_KEY,
	type ListingChange
} from './room-listing.ts';
import type { TransferRoom } from './room-transfer.ts';
import * as voice from './room-voice.ts';
import { welcomePlayers } from './room-welcome.ts';

type Parts = voice.VoiceHost;
type WaitingRoom = TransferRoom & Parts;
type Hello = Extract<ClientMessage, { type: 'hello' }>;
type Waiting = Extract<Attachment, { role: 'waiting' }>;
type Host = Extract<Attachment, { role: 'host' }>;

const attachmentOf = (ws: WebSocket) => ws.deserializeAttachment() as Attachment | null;

/** The open sockets of `role`, leaving out one that is going. */
function socketsOf<R extends 'waiting' | 'host'>(
	ctx: DurableObjectState,
	role: R,
	going?: WebSocket
): { ws: WebSocket; who: Extract<Attachment, { role: R }> }[] {
	return ctx.getWebSockets().flatMap((ws) => {
		const who = attachmentOf(ws);
		if (who?.role !== role || ws === going || ws.readyState !== WebSocket.OPEN) return [];
		return [{ ws, who: who as Extract<Attachment, { role: R }> }];
	});
}

/** Who waits now, by their phone being connected. */
const waitingNow = (ctx: DurableObjectState, going?: WebSocket): Set<string> =>
	new Set(socketsOf(ctx, 'waiting', going).map(({ who }) => who.memberId));

const storytellerInside = (ctx: DurableObjectState, going?: WebSocket): boolean =>
	socketsOf(ctx, 'host', going).some(({ who }) => who.waiting?.inside);

/** Whether this hello came from the device that runs the room, by its host key. */
export async function holdsHostKey(room: RoomState, key: unknown): Promise<boolean> {
	return typeof key === 'string' && runsRoom(room, await sha256(key));
}

/** Someone who must wait says hello: they wait, or are turned away for having no place to. */
export async function waitAtDoor(
	host: WaitingRoom,
	ws: WebSocket,
	room: RoomState,
	memberId: string,
	hello: Hello
): Promise<void> {
	if ((hello.protocol ?? 1) < WAITING_PROTOCOL)
		return refuse(ws, 'too-old', 4426, 'Update the app');
	const next = putWaiting(room, memberId, waitingNow(host.ctx));
	if (!next) return refuse(ws, 'room-full', 4429, 'Waiting room full');
	ws.serializeAttachment({ role: 'waiting', memberId } satisfies Attachment);
	await host.save(next);
}

/** A message from someone waiting: their name and look, the waiting room's call, or leaving. */
export async function waitingMessage(
	host: WaitingRoom,
	ws: WebSocket,
	{ memberId: id }: Waiting,
	message: ClientMessage,
	raw: string,
	room: RoomState
): Promise<void> {
	if (message.type.startsWith('voice-')) return toCall(host, ws, JSON.parse(raw), room);
	let next = room;
	if (message.type === 'request') next = changeWaiting(room, (as) => setName(as, id, message));
	else if (message.type === 'look') {
		const avatars = await host.ctx.storage.get<Record<string, string>>('avatars');
		next = changeWaiting(room, (as) => setLook(as, id, message, avatars?.[id]));
	} else if (message.type === 'leave') {
		next = dropWaiting(room, id);
		for (const socket of socketsFor(host.ctx, id)) closeSocket(socket, 1000, 'Left');
	}
	if (next !== room) await host.save(next);
}

const socketsFor = (ctx: DurableObjectState, memberId: unknown): WebSocket[] =>
	socketsOf(ctx, 'waiting').flatMap(({ ws, who }) => (who.memberId === memberId ? [ws] : []));

export function isWaitingHostMessage(message: ClientMessage): message is WaitingHostMessage {
	return message.type.startsWith('waiting-');
}

/** What the Storyteller's device does with its waiting room. */
export async function waitingHostMessage(
	host: WaitingRoom,
	ws: WebSocket,
	message: WaitingHostMessage,
	room: RoomState
): Promise<void> {
	switch (message.type) {
		case 'waiting-voice':
			return toCall(host, ws, message.message, room);
		case 'waiting-room':
			return settle(host, room, setWaitingRoom(room, message.on));
		case 'waiting-let-in': {
			const { memberId } = message;
			// One with no name yet isn't in the Storyteller's list: they are not part of everyone.
			const named = waitingHostView(room, waitingNow(host.ctx), false).people.map((p) => p.id);
			return bringIn(host, room, memberId === undefined ? named : [memberId]);
		}
		case 'waiting-turn-away':
			if (!isWaiting(room, message.memberId)) return;
			for (const socket of socketsFor(host.ctx, message.memberId)) {
				refuse(socket, 'turned-away', 4403, 'Turned away');
			}
			return host.save(dropWaiting(room, message.memberId));
		case 'waiting-block':
			if (!isWaiting(room, message.memberId)) return;
			for (const socket of socketsFor(host.ctx, message.memberId)) refuseRemoved(socket);
			return host.save(blockWaiting(room, message.memberId));
		case 'waiting-enter': {
			const { inside: _was, ...kept } = (attachmentOf(ws) as Host).waiting ?? {};
			void _was;
			const waiting = { ...kept, ...(message.on === true ? { inside: true as const } : {}) };
			ws.serializeAttachment({ ...(attachmentOf(ws) as Host), waiting } satisfies Attachment);
			return tellWaiting(host, room);
		}
	}
}

/** The room went on Public games or came off, which turns the waiting room on or off with it. */
export async function followListing(host: WaitingRoom, change: ListingChange): Promise<void> {
	const adults = change === 'public' ? await adultsInside(host) : undefined;
	const room = await host.load();
	if (!room) return;
	const next = setListed(room, change !== 'off');
	if (!adults) return settle(host, room, next);
	const asking = askEveryone(next, adults);
	await settle(host, room, asking);
	tellNowPublic(host.ctx, asking);
}

/** Saves a change to the waiting room itself; once it is off, everyone waiting comes in. */
async function settle(host: WaitingRoom, room: RoomState, next: RoomState): Promise<void> {
	if (next === room) return;
	if (waitingOn(next) || !next.waiting?.people) return host.save(next);
	const here = waitingNow(host.ctx);
	for (const { memberId } of next.waiting.people)
		if (!here.has(memberId)) next = dropWaiting(next, memberId);
	if (here.size) return bringIn(host, next, [...here]);
	return host.save(next);
}

/** They are in: members now, sent what anyone coming into the room is. */
async function bringIn(host: WaitingRoom, room: RoomState, ids: readonly string[]): Promise<void> {
	const { room: next, joined } = letIn(room, ids, presentMembers(host.ctx));
	const arrivals = joined.flatMap((memberId) =>
		socketsFor(host.ctx, memberId).map((ws) => ({ ws, memberId }))
	);
	for (const { ws } of arrivals) leaveCall(host, ws, room);
	await welcomePlayers(host, next, arrivals);
}

/** A socket closed: the others hear who is left, and the call lets go of it. */
export function waitingSocketGone(host: Parts, ws: WebSocket, room: RoomState): void {
	const who = attachmentOf(ws);
	if (who?.role !== 'waiting' && who?.role !== 'host') return;
	leaveCall(host, ws, room);
	host.ctx.waitUntil(tellWaiting(host, room, ws));
}

/** What each device was last sent, so a change on the board sends nobody the same again. */
const told = new WeakMap<WebSocket, string>();

function tell(ws: WebSocket, text: string): void {
	if (told.get(ws) === text) return;
	told.set(ws, text);
	sendText(ws, text);
}

/**
 * Tells the Storyteller's device who is waiting, and each of them what they may know, and keeps
 * their call as it should be: voice and cameras while the Storyteller is there.
 */
export async function tellWaiting(host: Parts, room: RoomState, going?: WebSocket): Promise<void> {
	const { ctx } = host;
	const waiting = socketsOf(ctx, 'waiting', going);
	const game = waiting.length ? await gameOf(ctx.storage, room) : undefined;
	const present = waitingNow(ctx, going);
	const inside = storytellerInside(ctx, going);
	const forHost = JSON.stringify(waitingHostView(room, present, inside));
	for (const { ws } of socketsOf(ctx, 'host', going)) tell(ws, forHost);
	const members = presentMembers(ctx, going);
	for (const { ws, who } of waiting)
		tell(ws, JSON.stringify(waitingView(room, who.memberId, present, members, inside, game)));
	if (!waitingOn(room) && !waiting.length && !inside) return;
	const call = callOf(host);
	const as = waitingAsRoom(room);
	await voice.setVoice(call, as, waitingCall(inside));
	voice.followVoiceRoster(call, as);
}

/** The name of the game people wait for, or the id of one the app brings. */
async function gameOf(
	storage: DurableObjectStorage,
	room: RoomState
): Promise<WaitingGame | undefined> {
	if (room.party) return room.party.file ? { name: room.party.file.name } : { id: room.party.kind };
	const script = await storage.get<ScriptView>('script');
	return script && { name: script.script.meta?.name || rulesetOf(script.script).name };
}

/** A message for the waiting room's call. The room decides what is on in it, not its Storyteller. */
function toCall(host: Parts, ws: WebSocket, raw: unknown, room: RoomState): Promise<void> {
	const message = parseVoiceMessage(raw);
	if (message && storytellerOnly(message)) return Promise.resolve();
	const call = callOf(host);
	const mine = call.sockets.wrap(ws);
	const who = mine.deserializeAttachment() as Parameters<typeof voice.voiceMessage>[2];
	return voice.voiceMessage(call, mine, who, raw, waitingAsRoom(room));
}

function leaveCall(host: Parts, ws: WebSocket, room: RoomState): void {
	const call = callOf(host);
	const gone = voice.voiceSocketGone(call, call.sockets.wrap(ws), waitingAsRoom(room));
	host.ctx.waitUntil(gone.catch((error: unknown) => console.error('waiting', String(error))));
}

/** An admin suspended the account on these sockets: they leave this call too. */
export function endWaitingCallOf(
	host: Parts,
	room: RoomState,
	sockets: readonly WebSocket[]
): Promise<void> {
	const call = callOf(host);
	const wrapped = sockets.map((ws) => call.sockets.wrap(ws));
	return voice.endCallOf(call, waitingAsRoom(room), wrapped);
}

/** The storage keys of the waiting room's call, apart from the room's own. */
const PREFIX = 'waiting:';
/** Whether strangers may be in the room is the one thing its call asks of the room itself. */
const LISTED: readonly string[] = [LISTING_KEY, WAS_LISTED_KEY];

/** One per room, so the call code's own memory of it (its queue, its recent lines) holds. */
const calls = new WeakMap<DurableObjectState, Parts & { sockets: CallSockets }>();

/** The room's object as the waiting room's call sees it. */
function callOf(host: Parts): Parts & { sockets: CallSockets } {
	const known = calls.get(host.ctx);
	if (known) return known;
	const { ctx } = host;
	const sockets = new CallSockets(ctx);
	const key = (keys: string | string[]) =>
		typeof keys === 'string' ? PREFIX + keys : keys.map((k) => PREFIX + k);
	const storage = {
		get: (name: string) => ctx.storage.get(LISTED.includes(name) ? name : PREFIX + name),
		put: (name: string, value: unknown) => ctx.storage.put(PREFIX + name, value),
		delete: (names: string | string[]) => ctx.storage.delete(key(names) as string[])
	};
	const call = {
		sockets,
		ctx: {
			id: ctx.id,
			storage,
			getWebSockets: () => sockets.all(),
			getTags: (ws: WebSocket) => ctx.getTags(sockets.unwrap(ws)),
			waitUntil: (work: Promise<unknown>) => ctx.waitUntil(work)
		} as unknown as DurableObjectState,
		// Nothing said here is recorded or streamed, nor any message kept.
		townChat: false as const,
		env: {
			...host.env,
			ROOM_TRANSCRIBERS: undefined,
			RECORDINGS: undefined,
			STREAM_VIEW: undefined
		} as Parts['env']
	};
	calls.set(ctx, call);
	return call;
}

/**
 * The sockets in the waiting room's call, as the call code knows a room's: someone waiting is
 * its player, and the Storyteller's device its host, whose messages are wrapped to tell them
 * from the room's own call.
 */
class CallSockets {
	#wrapped = new WeakMap<WebSocket, WebSocket>();
	#real = new WeakMap<WebSocket, WebSocket>();
	#ctx: DurableObjectState;

	constructor(ctx: DurableObjectState) {
		this.#ctx = ctx;
	}

	all(): WebSocket[] {
		return this.#ctx.getWebSockets().flatMap((ws) => {
			const role = attachmentOf(ws)?.role;
			return role === 'waiting' || role === 'host' ? [this.wrap(ws)] : [];
		});
	}

	wrap(ws: WebSocket): WebSocket {
		const known = this.#wrapped.get(ws);
		if (known) return known;
		const wrapped = {
			get readyState() {
				return ws.readyState;
			},
			send: (text: string) =>
				ws.send(
					attachmentOf(ws)?.role === 'host' ? `{"type":"waiting-voice","message":${text}}` : text
				),
			deserializeAttachment: () => asCaller(attachmentOf(ws)),
			serializeAttachment: ({ voice: on }: { voice?: true }) => {
				const who = attachmentOf(ws);
				if (who?.role === 'waiting') ws.serializeAttachment({ ...who, voice: on });
				else if (who?.role === 'host')
					ws.serializeAttachment({ ...who, waiting: { ...who.waiting, voice: on } });
			}
		} as unknown as WebSocket;
		this.#wrapped.set(ws, wrapped);
		this.#real.set(wrapped, ws);
		return wrapped;
	}

	/** The room's own socket behind one of these. */
	unwrap(ws: WebSocket): WebSocket {
		return this.#real.get(ws) ?? ws;
	}
}

function asCaller(who: Attachment | null): Attachment | null {
	if (who?.role === 'waiting')
		return { role: 'player', memberId: who.memberId, ...(who.voice ? { voice: true } : {}) };
	if (who?.role === 'host')
		return {
			role: 'host',
			id: who.id,
			...(who.co && { co: true }),
			...(who.waiting?.voice ? { voice: true } : {})
		};
	return null;
}
