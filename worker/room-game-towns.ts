/**
 * Several towns in one room (core/sync/room-game-towns.ts): the Storyteller's device says which
 * games the towns have, each Storyteller opens one or another, and players go from one to the next.
 * What a device says is handled in its town, by the modules that handle it in any room
 * (town-context.ts).
 */
import {
	everyTown,
	inTown,
	isTown,
	moveBetweenTowns,
	seatByName,
	setTownGames,
	severalTowns,
	townOf,
	withTown,
	type GameTownsMessage
} from '../src/lib/core/sync/room-game-towns.ts';
import { cameAt } from '../src/lib/core/sync/room-storytellers.ts';
import { hostView, playerView, type RoomState } from '../src/lib/core/sync/room.ts';
import type { LiveRoom } from './room-live.ts';
import { presentMembers, send, type Attachment } from './room-sockets.ts';
import { sendSharedGame, tellStorytellers } from './room-storytellers.ts';
import { watchersOf } from './room-views.ts';
import { voiceRosterChanged } from './room-voice.ts';
import { sendTable } from './room-welcome.ts';
import { townContext, townPrefix } from './town-context.ts';

type Host = Extract<Attachment, { role: 'host' }>;

/** One of the room's towns, with the devices in it and its game. */
export interface LiveTown {
	town: number;
	ctx: DurableObjectState;
	room: RoomState;
}

/** The room's towns; with one game, the room itself. */
export const liveTowns = (ctx: DurableObjectState, room: RoomState): LiveTown[] =>
	everyTown(room).map((seen, town) => ({
		town,
		ctx: severalTowns(room) ? townContext(ctx, town) : ctx,
		room: seen
	}));

/** The room as `town` has it, for the modules that act on what a device there says. */
export function liveTown(live: LiveRoom, room: RoomState, town: number): LiveRoom {
	if (!severalTowns(room)) return live;
	return {
		...live,
		whole: live,
		ctx: townContext(live.ctx, town),
		load: async () => {
			const now = await live.load();
			return now && inTown(now, town);
		},
		save: async (seen) => {
			const now = await live.load();
			if (now) await live.save(withTown(now, town, seen));
		}
	};
}

/** What of a Storyteller's device's messages is about the room, whichever town it has open. */
const ROOM_WIDE: readonly string[] = [
	'open-transfer',
	'close-transfer',
	'answer-transfer',
	'offer-transfer',
	'storyteller-name',
	'storyteller-at',
	'drop-storyteller',
	'close'
];

/** The town a message from `who` is about; undefined when it is about the whole room. */
export function messageTown(
	room: RoomState,
	who: Extract<Attachment, { role: 'host' | 'player' }>,
	message: { type: string }
): number | undefined {
	if (who.role === 'player') return townOf(room, who.memberId);
	if (ROOM_WIDE.includes(message.type)) return undefined;
	return isTown(room, who.inTown) ? who.inTown : 0;
}

/** A Storyteller's device says something about the towns. */
export async function gameTownsMessage(
	live: LiveRoom,
	ws: WebSocket,
	message: Exclude<GameTownsMessage, { type: 'in-game-town' }>,
	room: RoomState
): Promise<void> {
	switch (message.type) {
		case 'game-towns':
			return setGames(live, message.games, room);
		case 'open-game-town':
			return openTown(live, ws, message.town, room);
		case 'move-between-towns': {
			const next = moveBetweenTowns(room, message.moves);
			return next === room ? undefined : live.save(next);
		}
	}
}

async function setGames(live: LiveRoom, games: unknown, before: RoomState): Promise<void> {
	const { room, started } = setTownGames(before, games);
	if (room === before) return;
	const { storage } = live.ctx;
	for (const town of started.filter((town) => town > 0)) {
		const kept = [...(await storage.list({ prefix: townPrefix(town) })).keys()];
		for (let i = 0; i < kept.length; i += 128) await storage.delete(kept.slice(i, i + 128));
	}
	for (const ws of live.ctx.getWebSockets()) {
		const who = ws.deserializeAttachment() as Attachment | null;
		if (who?.role === 'host' && who.inTown && !isTown(room, who.inTown)) setSocketTown(ws, who, 0);
	}
	await live.save(room);
	tellGameTowns(live.ctx, room);
	tellStorytellers(live.ctx, room);
}

/** Tells each Storyteller's device the towns there are, and which it has open; `to`: one alone. */
export function tellGameTowns(ctx: DurableObjectState, room: RoomState, to?: WebSocket): void {
	for (const ws of to ? [to] : ctx.getWebSockets()) {
		const who = ws.deserializeAttachment() as Attachment | null;
		if (who?.role !== 'host') continue;
		send(ws, { type: 'game-towns', games: room.townGames ?? [], open: who.inTown ?? 0 });
	}
}

function setSocketTown(ws: WebSocket, who: Attachment, town: number): void {
	const { inTown: _was, ...rest } = who as Host;
	void _was;
	ws.serializeAttachment({ ...rest, ...(town && { inTown: town }) } satisfies Attachment);
}

/** This Storyteller's device looks at another town: it is sent that one as if it had just come. */
async function openTown(
	live: LiveRoom,
	ws: WebSocket,
	town: unknown,
	room: RoomState
): Promise<void> {
	if (!isTown(room, town) || !severalTowns(room)) return;
	const { ctx } = live;
	const { at: _seat, ...who } = ws.deserializeAttachment() as Host;
	void _seat;
	setSocketTown(ws, who, town);
	tellGameTowns(ctx, room, ws);
	tellHostTown(ctx, ws, room, town);
	tellStorytellers(ctx, room);
	await sendSharedGame(townContext(ctx, town), ws, inTown(room, town));
	// In the call too, they hear the town they have open.
	await voiceRosterChanged(live, room);
}

/** Players who came are at their seats, in the towns no Storyteller's device has open too. */
export function seatedAway(ctx: DurableObjectState, room: RoomState): RoomState {
	if (!severalTowns(room)) return room;
	const open = ctx.getWebSockets().flatMap((ws) => {
		const who = ws.deserializeAttachment() as Attachment | null;
		return who?.role === 'host' ? [who.inTown ?? 0] : [];
	});
	return seatByName(room, new Set(open));
}

/** What a Storyteller's device sees of the town it has open. */
export function tellHostTown(
	ctx: DurableObjectState,
	ws: WebSocket,
	room: RoomState,
	town: number
): void {
	const seen = inTown(room, town);
	const { id } = ws.deserializeAttachment() as Host;
	send(ws, hostView(seen, presentMembers(ctx), cameAt(room, id)));
	send(ws, { type: 'watchers', count: watchersOf(ctx, seen) });
}

/** The shared game of the town a Storyteller's device has open, and then the others' for its Towns tab. */
export async function sendGames(
	ctx: DurableObjectState,
	ws: WebSocket,
	room: RoomState
): Promise<void> {
	const { inTown: open = 0 } = ws.deserializeAttachment() as Host;
	const towns = liveTowns(ctx, room);
	for (const { ctx: at, room: seen } of [towns[open], ...towns.filter((t) => t.town !== open)])
		await sendSharedGame(at, ws, seen);
}

/**
 * Each player's device hears the town its person is in. Whoever came to another one is sent its
 * table's script, and the finished grimoire when its game is over; their view follows.
 */
export async function followMembers(ctx: DurableObjectState, room: RoomState): Promise<void> {
	for (const ws of ctx.getWebSockets()) {
		const who = ws.deserializeAttachment() as Attachment | null;
		if (who?.role !== 'player') continue;
		const town = townOf(room, who.memberId);
		if (town === (who.inTown ?? 0)) continue;
		setSocketTown(ws, who, town);
		const seen = inTown(room, town);
		// First, as what comes after is of a game this device hasn't heard of.
		send(ws, playerView(seen, who.memberId, presentMembers(ctx)));
		await sendTable(severalTowns(room) ? townContext(ctx, town) : ctx, seen, ws, who.memberId);
	}
}
