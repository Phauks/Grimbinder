/**
 * Several Storytellers running one room together (core/sync/room-storytellers.ts): who they are,
 * and the game they share. The room keeps that game's log, entry by entry, and decides which
 * change came first (core/sync/shared-game.ts); it never works out a rule. All of it goes when
 * the game is over, another starts, or one Storyteller is left.
 */
import type { LogEntry } from '../src/lib/core/engine/log.ts';
import {
	storytellerId,
	dropStoryteller,
	isShared,
	nameStoryteller,
	storytellerAt,
	storytellersOf,
	type StorytellerEntry
} from '../src/lib/core/sync/room-storytellers.ts';
import { isTownsGame } from '../src/lib/core/sync/room-game-towns.ts';
import type { RoomState, ServerMessage } from '../src/lib/core/sync/room.ts';
import {
	shareLog,
	takeChange,
	type SharedLogState,
	type StorytellersMessage
} from '../src/lib/core/sync/shared-game.ts';
import {
	isDeskValue,
	withDeskChange,
	type Desk,
	type DeskValue
} from '../src/lib/core/sync/shared-desk.ts';
import { coStoryteller, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import { storytellerGone } from './room-accounts.ts';
import { forgetChatBlocks } from './room-chat-blocks.ts';
import { newStoryteller } from './room-chat.ts';
import { passSlowNews } from './room-slow-news.ts';
import { closeSocket, send, type Attachment } from './room-sockets.ts';
import { townOfContext, wholeContext } from './town-context.ts';
import { storytellersToTown } from './room-voice-talks.ts';

/** What of the room this needs. */
interface SharedRoom {
	readonly ctx: DurableObjectState;
	save(room: RoomState): Promise<void>;
}

type Host = Extract<Attachment, { role: 'host' }>;
type Message<T extends StorytellersMessage['type']> = Extract<StorytellersMessage, { type: T }>;

const LOG = 'shared-log';
const ENTRY = 'shared-entry:';
const DESK = 'shared-desk:';
/** Storage takes this many keys at once (developers.cloudflare.com/durable-objects/platform/limits/). */
const KEYS = 128;
/** The parts beside the log are small, and few. */
const MAX_DESK_PART = 64 * 1024;
const PART = /^[a-z][a-zA-Z]{0,29}$/;

const MESSAGES: readonly string[] = [
	'share-game',
	'shared-change',
	'want-shared-game',
	'desk',
	'storyteller-name',
	'storyteller-at',
	'drop-storyteller'
] satisfies StorytellersMessage['type'][];

export const isStorytellersMessage = (message: { type: string }): message is StorytellersMessage =>
	MESSAGES.includes(message.type);

/** In order as text, so a list of them comes back in order. */
const entryKey = (i: number) => ENTRY + String(i).padStart(6, '0');

const isOver = (room: RoomState) => !!room.ended && room.ended.gameId === room.gameId;

/** Each Storyteller's device here now, in the order they connected. */
function hostsHere(ctx: DurableObjectState, going?: WebSocket): { ws: WebSocket; who: Host }[] {
	return wholeContext(ctx)
		.getWebSockets()
		.flatMap((ws) => {
			const who = ws.deserializeAttachment() as Attachment | null;
			if (who?.role !== 'host' || ws === going || ws.readyState !== WebSocket.OPEN) return [];
			return [{ ws, who }];
		});
}

/** The device that tells the players' devices of the game: the first Storyteller's here, in that town. */
function publisher(room: RoomState, hosts: { ws: WebSocket; who: Host }[]): WebSocket | undefined {
	for (const { id } of storytellersOf(room)) {
		const host = hosts.find(({ who }) => who.id === id);
		if (host) return host.ws;
	}
	return undefined;
}

/** Tells each Storyteller's device who runs the room, who is here and what each has open. */
export function tellStorytellers(
	ctx: DurableObjectState,
	room: RoomState,
	going?: WebSocket
): void {
	const hosts = hostsHere(ctx, going);
	const inTheTown = (town = 0) => hosts.filter(({ who }) => (who.inTown ?? 0) === town);
	for (const { ws, who: me } of hosts) {
		const list = storytellersOf(room).map((one): StorytellerEntry => {
			const here = hosts.filter(({ who }) => who.id === one.id);
			const at = here.find(({ who }) => who.at)?.who.at;
			const town = here[0]?.who.inTown;
			return {
				...one,
				...(here.length && { here: true }),
				...(one.id === me.id && { you: true }),
				...(at && { at }),
				...(town && { town })
			};
		});
		send(ws, {
			type: 'storytellers',
			list,
			publishes: ws === publisher(room, inTheTown(me.inTown))
		});
	}
}

/** How the game ended, to a device that was away as it did: its copy went with it. */
function endedNews({ ended }: RoomState): ServerMessage {
	const { gameId, winner, reason } = ended!;
	const change = { ended: { endedAt: Date.now(), winner, reason } };
	return { type: 'desk', gameId, part: 'ended', change };
}

/** Asks the devices that were here already for the game, as another Storyteller joins them. */
export async function askForGame(ctx: DurableObjectState, room: RoomState): Promise<void> {
	if (!isShared(room) || isOver(room) || (await ctx.storage.get(LOG))) return;
	for (const { ws } of hostsHere(ctx)) send(ws, { type: 'share-wanted' });
}

/**
 * News of the game in `ctx`'s town to a Storyteller's device, which may have another one open
 * (room-game-towns.ts) and keeps this one for its Towns tab.
 */
function sendGameNews(ctx: DurableObjectState, ws: WebSocket, message: ServerMessage): void {
	const town = townOfContext(ctx);
	const { inTown: open = 0 } = ws.deserializeAttachment() as Host;
	if (town === undefined || town === open) return send(ws, message);
	send(ws, { type: 'from-game-town', town, message });
}

/** The shared game to a device that joins, or lost count; or asks a device with one for it. */
export async function sendSharedGame(
	ctx: DurableObjectState,
	ws: WebSocket,
	room: RoomState
): Promise<void> {
	if (!isShared(room)) return;
	const log = await ctx.storage.get<SharedLogState>(LOG);
	if (!log && isOver(room)) return sendGameNews(ctx, ws, endedNews(room));
	if (!log) return sendGameNews(ctx, ws, { type: 'share-wanted' });
	const entries = await ctx.storage.list<LogEntry>({ prefix: ENTRY });
	const desk = await ctx.storage.list<DeskValue>({ prefix: DESK });
	sendGameNews(ctx, ws, {
		type: 'shared-game',
		gameId: log.gameId,
		version: log.version,
		last: log.last,
		recent: log.recent,
		log: { entries: [...entries.values()], cursor: log.cursor },
		desk: Object.fromEntries([...desk].map(([key, value]) => [key.slice(DESK.length), value]))
	});
}

/** Stores many keys, as many at once as storage takes. */
async function putAll(storage: DurableObjectStorage, all: [string, unknown][]): Promise<void> {
	for (let i = 0; i < all.length; i += KEYS)
		await storage.put(Object.fromEntries(all.slice(i, i + KEYS)));
}

async function deleteAll(storage: DurableObjectStorage, keys: string[]): Promise<void> {
	for (let i = 0; i < keys.length; i += KEYS) await storage.delete(keys.slice(i, i + KEYS));
}

/** Nothing of a shared game stays. */
async function forgetShared(storage: DurableObjectStorage): Promise<void> {
	const kept = [
		...(await storage.list({ prefix: ENTRY })).keys(),
		...(await storage.list({ prefix: DESK })).keys()
	];
	await deleteAll(storage, [LOG, ...kept]);
}

/** The room changed: a game that is over, or that nobody shares any more, goes. */
export async function followShared(ctx: DurableObjectState, room: RoomState): Promise<void> {
	const log = await ctx.storage.get<SharedLogState>(LOG);
	if (log && (!isShared(room) || room.ended?.gameId === log.gameId))
		await forgetShared(ctx.storage);
}

const isPart = (part: unknown, value: unknown): part is string =>
	typeof part === 'string' &&
	PART.test(part) &&
	isDeskValue(value) &&
	JSON.stringify(value).length <= MAX_DESK_PART;

const deskOf = (desk: unknown): [string, DeskValue][] =>
	typeof desk === 'object' && desk
		? Object.entries(desk as Desk).filter(([part, value]) => isPart(part, value))
		: [];

/** A device starts the game the Storyteller's devices share. */
async function shareGame(
	ctx: DurableObjectState,
	ws: WebSocket,
	{ id, gameId, version, log, desk }: Message<'share-game'>,
	room: RoomState
): Promise<void> {
	if (!isShared(room) || typeof gameId !== 'string' || typeof id !== 'string') return;
	if (!isTownsGame(room, gameId)) return;
	if (typeof version !== 'number') return;
	const { entries, cursor } = log ?? {};
	if (!Array.isArray(entries) || !entries.every((e) => Array.isArray(e?.events))) return;
	if (!Number.isInteger(cursor) || cursor < 1 || cursor > entries.length) return;
	const { storage } = ctx;
	const now = await storage.get<SharedLogState>(LOG);
	// Another device was first, or this one came back: what the room has stands.
	if (now?.gameId === gameId) return sendSharedGame(ctx, ws, room);
	if (room.ended?.gameId === gameId) return;
	await forgetShared(storage);
	await putAll(storage, [
		...entries.map((entry, i): [string, unknown] => [entryKey(i), entry]),
		...deskOf(desk).map(([part, value]): [string, unknown] => [DESK + part, value]),
		[LOG, shareLog({ gameId, version }, log, id)]
	]);
	for (const { ws: host } of hostsHere(ctx)) await sendSharedGame(ctx, host, room);
}

/** A change, which every device hears of if it was the first after the one it names. */
async function changeGame(
	ctx: DurableObjectState,
	{ id, after, change }: Message<'shared-change'>
): Promise<void> {
	const { storage } = ctx;
	const log = await storage.get<SharedLogState>(LOG);
	const next = log && takeChange(log, { id, after, change });
	// Not told: its device hears of the change that came first, and makes its own again.
	if (!next) return;
	if ('entry' in change) {
		// What was undone is no longer there to redo.
		const undone = Array.from({ length: log.length - log.cursor }, (_, i) => log.cursor + i);
		await deleteAll(storage, undone.map(entryKey));
		await storage.put(entryKey(log.cursor), change.entry);
	}
	await storage.put(LOG, next);
	for (const { ws } of hostsHere(ctx))
		sendGameNews(ctx, ws, { type: 'shared-change', id, after, change });
}

/** What changed beside the log: for every device here, and for one that joins later. */
async function changeDesk(
	ctx: DurableObjectState,
	ws: WebSocket,
	{ gameId, part, change }: Message<'desk'>,
	room: RoomState
): Promise<void> {
	if (!isShared(room) || typeof gameId !== 'string' || !isPart(part, change)) return;
	const log = await ctx.storage.get<SharedLogState>(LOG);
	if (log?.gameId === gameId) {
		const next = withDeskChange((await ctx.storage.get<DeskValue>(DESK + part)) ?? {}, change);
		if (!isPart(part, next)) return;
		await ctx.storage.put(DESK + part, next);
	}
	const news = { type: 'desk', gameId, part, change } as const;
	for (const { ws: host } of hostsHere(ctx))
		sendGameNews(ctx, host, host === ws ? { ...news, mine: true } : news);
}

/** A Storyteller leaves, or is taken off by another: their device runs the room no longer. */
async function drop(live: SharedRoom, id: string, room: RoomState): Promise<void> {
	const left = dropStoryteller(room, id);
	if (!left) return;
	for (const { ws, who } of hostsHere(live.ctx)) {
		if (who.id !== id) continue;
		send(ws, { type: 'handed-over' });
		closeSocket(ws, 4409, 'No longer a Storyteller');
	}
	const wasFirst = id === storytellerId(room.hostKeyHash);
	const first = storytellerId(left.room.hostKeyHash);
	await storytellerGone(live.ctx, id, room, left.room);
	// Nothing more of the game reaches them, and the next one is the first now.
	await passSlowNews(
		live.ctx,
		wasFirst ? STORYTELLER : coStoryteller(id),
		wasFirst ? coStoryteller(first) : undefined
	);
	await forgetChatBlocks(live.ctx, wasFirst ? STORYTELLER : coStoryteller(id));
	if (wasFirst) {
		newStoryteller(live.ctx);
		await storytellersToTown(live.ctx, [STORYTELLER, coStoryteller(first)]);
	}
	await live.save(left.room);
	// In the call too: their device connects again as the first.
	for (const { ws, who } of hostsHere(live.ctx))
		if (who.co && who.id === first) closeSocket(ws, 1012, 'First Storyteller now');
	tellStorytellers(live.ctx, left.room);
}

/** What a Storyteller's device says to the others, through the room. */
export async function storytellersMessage(
	live: SharedRoom,
	ws: WebSocket,
	who: Host,
	message: StorytellersMessage,
	room: RoomState
): Promise<void> {
	const { ctx } = live;
	switch (message.type) {
		case 'share-game':
			return shareGame(ctx, ws, message, room);
		case 'shared-change':
			return changeGame(ctx, message);
		case 'want-shared-game':
			return sendSharedGame(ctx, ws, room);
		case 'desk':
			return changeDesk(ctx, ws, message, room);
		case 'storyteller-name': {
			const named = nameStoryteller(room, who.id, message.name, message.avatar);
			if (named === room) return;
			await live.save(named);
			return tellStorytellers(ctx, named);
		}
		case 'storyteller-at': {
			const { at: _before, ...rest } = who;
			void _before;
			const at = storytellerAt(message.seatId);
			ws.serializeAttachment({ ...rest, ...(at && { at }) } satisfies Attachment);
			return tellStorytellers(ctx, room);
		}
		case 'drop-storyteller':
			return drop(live, message.id, room);
	}
}
