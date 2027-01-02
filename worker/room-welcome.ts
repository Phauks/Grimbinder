/** What a phone is sent as it comes into the room, straight away or from the waiting room. */
import {
	canReveal,
	grimViewersOf,
	markHere,
	type GrimoireView,
	type RevealView,
	type RoomState,
	type ScriptView
} from '../src/lib/core/sync/room.ts';
import { inTown, severalTowns, townOf, withTown } from '../src/lib/core/sync/room-game-towns.ts';
import { linkAccount, notePresence } from './room-accounts.ts';
import { notePhones } from './room-ledger.ts';
import { sendNightGrimoire } from './room-night-grimoire.ts';
import { presentMembers, send, tellAdminWatching, type Attachment } from './room-sockets.ts';
import type { TransferRoom } from './room-transfer.ts';
import { townContext } from './town-context.ts';

/** A phone and the member it is. */
export interface Arrival {
	ws: WebSocket;
	memberId: string;
}

/** Brings in `arrivals`, members of `room` already, and sends each what the room has for it. */
export async function welcomePlayers(
	{ ctx, env, save }: TransferRoom,
	room: RoomState,
	arrivals: readonly Arrival[]
): Promise<void> {
	let next = room;
	for (const { ws, memberId } of arrivals) {
		const town = townOf(next, memberId);
		const who: Attachment = { role: 'player', memberId, ...(town && { inTown: town }) };
		ws.serializeAttachment(who);
		await linkAccount(ctx, ws, memberId);
		ctx.waitUntil(notePresence(ctx, env, ws, true).catch(() => {}));
		next = withTown(next, town, markHere(inTown(next, town), memberId));
	}
	// Saved even when nothing changed, so the Storyteller sees this phone is here now.
	await save(next);
	await notePhones(ctx.storage, presentMembers(ctx).size);
	for (const { ws, memberId } of arrivals) {
		const town = townOf(next, memberId);
		const at = severalTowns(next) ? townContext(ctx, town) : ctx;
		await sendTable(at, inTown(next, town), ws, memberId);
		tellAdminWatching(ctx, { to: ws });
	}
}

/** What a phone needs of the game it is in, beside its view of it. */
export async function sendTable(
	ctx: DurableObjectState,
	room: RoomState,
	ws: WebSocket,
	memberId: string
): Promise<void> {
	const script = await ctx.storage.get<ScriptView>('script');
	if (script) send(ws, script);
	const reveal = await ctx.storage.get<RevealView>('reveal');
	// A phone joining after the Storyteller shared the finished grimoire gets it too.
	if (reveal && canReveal(room, reveal.gameId)) send(ws, reveal);
	// And one with Grim view, the grimoire as it is now.
	if (grimViewersOf(room).includes(memberId)) {
		const grimoire = await ctx.storage.get<GrimoireView>('grimoire');
		if (grimoire) send(ws, grimoire);
	}
	// And one looking at the Grimoire for its night step, what it was given.
	await sendNightGrimoire(ctx, room, memberId, ws);
}
