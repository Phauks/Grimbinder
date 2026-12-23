/**
 * The room's Public Town displays in the Storyteller's Players (Trevor, 2026-12-18): which ones
 * the room has seen, kept under their own storage key, and which are connected now, from their
 * sockets. The Storyteller's device hears the list whenever it changes, and can rename a display
 * or remove it (src/lib/core/sync/room-towns.ts).
 */
import {
	addTown,
	canReveal,
	parseTownId,
	removeTown,
	renameTown,
	townId,
	townsView,
	townView,
	waitingOn,
	type ClientMessage,
	type RevealView,
	type RoomState,
	type ScriptView,
	type TownBook
} from '../src/lib/core/sync/room.ts';
import { holdsHostKey } from './room-waiting.ts';
import { closeSocket, send, sendText, type Attachment, tellAdminWatching } from './room-sockets.ts';

const KEY = 'towns';

async function book(ctx: DurableObjectState): Promise<TownBook> {
	return (await ctx.storage.get<TownBook>(KEY)) ?? {};
}

/** The displays connected now, each with whether it draws the board in the Storyteller's shape. */
function here(ctx: DurableObjectState, going?: WebSocket): Map<string, boolean> {
	const on = new Map<string, boolean>();
	for (const socket of ctx.getWebSockets()) {
		const who = socket.deserializeAttachment() as Attachment | null;
		if (who?.role !== 'town' || socket === going || socket.readyState !== WebSocket.OPEN) continue;
		on.set(who.townId, on.get(who.townId) || !!who.shape);
	}
	return on;
}

/** Sends the list to one Storyteller's socket, or every one, leaving out a socket that is going. */
export async function tellTowns(
	ctx: DurableObjectState,
	options: { to?: WebSocket; going?: WebSocket } = {}
): Promise<void> {
	const text = JSON.stringify(townsView(await book(ctx), here(ctx, options.going)));
	if (options.to) return sendText(options.to, text);
	for (const socket of ctx.getWebSockets()) {
		const who = socket.deserializeAttachment() as Attachment | null;
		if (who?.role === 'host') sendText(socket, text);
	}
}

/** A display joining: listed the first time, by the next free number, and the Storyteller told. */
/**
 * A Public Town display says hello: the public table and the script, as every phone has them,
 * and no member, so it is in no member list or count. Listed in the Storyteller's Players by
 * its key (Trevor, 2026-12-18).
 */
export async function welcomeTown(
	ctx: DurableObjectState,
	ws: WebSocket,
	room: RoomState,
	keyHash: string,
	hello: Extract<ClientMessage, { type: 'hello' }>
): Promise<void> {
	// The waiting room keeps the board from anyone new, so a new display waits for it to be off
	// (room-waiting.ts), unless the Storyteller opens it on their own device.
	const known = (await book(ctx))[townId(keyHash)];
	if (waitingOn(room) && !known && !(await holdsHostKey(room, hello.host))) {
		send(ws, { type: 'refused', reason: 'waiting-room' });
		return closeSocket(ws, 4403, 'Waiting room on');
	}
	const script = await ctx.storage.get<ScriptView>('script');
	if (script) send(ws, script);
	send(ws, townView(room));
	tellAdminWatching(ctx, { to: ws });
	// The finished grimoire, as phones get it: the town is the players' grim.
	const reveal = await ctx.storage.get<RevealView>('reveal');
	if (reveal && canReveal(room, reveal.gameId)) send(ws, reveal);
	await townJoined(ctx, ws, townId(keyHash), hello.shape);
}

/** A message from a Public Town display: only its board shape; anything else is ignored. */
export async function townMessage(
	ctx: DurableObjectState,
	ws: WebSocket,
	id: string,
	message: ClientMessage
): Promise<void> {
	if (message.type === 'town-shape') await townShape(ctx, ws, id, message.on);
}

async function townJoined(
	ctx: DurableObjectState,
	ws: WebSocket,
	townId: string,
	shape: unknown
): Promise<void> {
	ws.serializeAttachment({ role: 'town', townId, shape: shape === true } satisfies Attachment);
	const towns = await book(ctx);
	const next = addTown(towns, townId);
	if (next !== towns) await ctx.storage.put(KEY, next);
	await tellTowns(ctx);
}

/** A display switching between the Storyteller's board shape and filling its screen. */
async function townShape(
	ctx: DurableObjectState,
	ws: WebSocket,
	townId: string,
	on: unknown
): Promise<void> {
	if (typeof on !== 'boolean') return;
	ws.serializeAttachment({ role: 'town', townId, shape: on } satisfies Attachment);
	await tellTowns(ctx);
}

/** The Storyteller renaming or removing a display; false for any other message. */
export async function hostTownMessage(
	ctx: DurableObjectState,
	message: ClientMessage
): Promise<boolean> {
	if (message.type !== 'rename-town' && message.type !== 'remove-town') return false;
	const id = parseTownId(message.id);
	if (!id) return true;
	const towns = await book(ctx);
	const next =
		message.type === 'rename-town' ? renameTown(towns, id, message.name) : removeTown(towns, id);
	if (next === towns) return true;
	await ctx.storage.put(KEY, next);
	if (message.type === 'remove-town') {
		for (const socket of ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role !== 'town' || who.townId !== id) continue;
			send(socket, { type: 'refused', reason: 'removed' });
			closeSocket(socket, 4403, 'Removed from the room');
		}
	}
	await tellTowns(ctx);
	return true;
}
