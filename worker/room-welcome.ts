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
import { linkAccount, notePresence } from './room-accounts.ts';
import { notePhones } from './room-ledger.ts';
import { sendNightGrimoire } from './room-night-grimoire.ts';
import { presentMembers, send, tellAdminWatching, type Attachment } from './room-sockets.ts';
import type { TransferRoom } from './room-transfer.ts';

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
		ws.serializeAttachment({ role: 'player', memberId } satisfies Attachment);
		await linkAccount(ctx, ws, { memberId });
		ctx.waitUntil(notePresence(ctx, env, ws, true).catch(() => {}));
		next = markHere(next, memberId);
	}
	// Saved even when nothing changed, so the Storyteller sees this phone is here now.
	await save(next);
	await notePhones(ctx.storage, presentMembers(ctx).size);
	const script = await ctx.storage.get<ScriptView>('script');
	const reveal = await ctx.storage.get<RevealView>('reveal');
	for (const { ws, memberId } of arrivals) {
		if (script) send(ws, script);
		tellAdminWatching(ctx, { to: ws });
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
}
