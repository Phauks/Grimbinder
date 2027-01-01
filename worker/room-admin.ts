/**
 * What admins ask of a room: how it stands on Live games, what a report of it is about, and what
 * they do to it (admin-act.ts).
 */
import { liveGame, type LiveGame } from '../src/lib/core/sync/live-games.ts';
import {
	supportsProtocol,
	townView,
	type ClientMessage,
	type RoomState,
	type ScriptView
} from '../src/lib/core/sync/room.ts';
import { roomIdleMs } from '../src/lib/core/sync/slow-game.ts';
import { accountSockets, reportedAccount, socketAccount } from './room-accounts.ts';
import { gamesRun } from './room-ledger.ts';
import { LISTING_KEY, listedName, unlist, type ListingRoom } from './room-listing.ts';
import {
	hostConnected,
	presentMembers,
	refuse,
	send,
	tellAdminWatching,
	type Attachment
} from './room-sockets.ts';
import { accountGone } from './room-stream-messages.ts';
import { endCallOf, type VoiceHost } from './room-voice.ts';
import { endWaitingCallOf } from './room-waiting.ts';

/** What Live games shows of a room. */
export async function roomLiveGame(
	ctx: DurableObjectState,
	room: RoomState | undefined,
	code: string,
	opened?: number
): Promise<LiveGame | undefined> {
	if (!room) return undefined;
	const script = await ctx.storage.get<ScriptView>('script');
	const expires = await ctx.storage.getAlarm();
	return liveGame(code, room, script?.script, {
		phones: presentMembers(ctx).size,
		storyteller: hostConnected(ctx),
		games: await gamesRun(ctx.storage),
		active: expires === null ? Date.now() : expires - roomIdleMs(room),
		...(opened === undefined ? {} : { opened })
	});
}

/** The room's name on Public games, and the account a report of it is about (report-about.ts). */
export async function reportedRoom(
	ctx: DurableObjectState,
	room: RoomState | undefined,
	requester?: string,
	person?: string,
	line?: string
): Promise<{ name: string; account?: string } | undefined> {
	if (!room) return undefined;
	const account = await reportedAccount(ctx, room, requester, person, line);
	return { name: (await listedName(ctx.storage)) ?? '', ...(account && { account }) };
}

/** `suspended`: the account it names has to stop its call, its stream and its listing here. */
export type RoomAct = 'end-listing' | 'close-room' | { suspended: string };

const isHost = (ws: WebSocket) =>
	(ws.deserializeAttachment() as Attachment | null)?.role === 'host';

/** Its waiting room stays as it is, so nobody waiting is let in by an admin. */
async function endListing(room: ListingRoom): Promise<boolean> {
	const code = await room.ctx.storage.get<string>('code');
	if (!code || !(await room.ctx.storage.get(LISTING_KEY))) return false;
	await unlist(room.ctx.storage, room.env, code);
	for (const ws of room.ctx.getWebSockets()) {
		if (isHost(ws)) send(ws, { type: 'listing', listing: null });
	}
	return true;
}

/**
 * The account of the room's Storyteller, who hears of what was done (none when they aren't signed
 * in), or false when there was nothing to do it to.
 */
export async function actOnRoom(
	host: ListingRoom & VoiceHost,
	room: RoomState | undefined,
	act: RoomAct,
	close: () => Promise<void>
): Promise<{ account?: string } | false> {
	if (!room) return false;
	const { ctx } = host;
	// Read first: closing the room forgets it.
	const account = await reportedAccount(ctx, room, undefined, undefined);
	if (act === 'close-room') await close();
	else if (act === 'end-listing') {
		if (!(await endListing(host))) return false;
	} else {
		const sockets = accountSockets(ctx, act.suspended);
		await endCallOf(host, room, sockets);
		// The Storyteller may be in there. Someone waiting is in no room yet, so no admin's act finds
		// them here: their account is checked each time they write or join the call.
		await endWaitingCallOf(host, room, sockets);
		if (sockets.some((ws) => isHost(ws) && socketAccount(ctx, ws) === act.suspended)) {
			await endListing(host);
		}
		await accountGone(host, room, act.suspended);
	}
	return { ...(account && { account }) };
}

/** An admin's device watches the room: it is sent what the room holds now. */
export async function adminHello(
	ctx: DurableObjectState,
	ws: WebSocket,
	message: ClientMessage,
	room: RoomState
): Promise<void> {
	if (message.type !== 'hello') return;
	if (!supportsProtocol(message.protocol)) return refuse(ws, 'too-old', 4426, 'Update the app');
	// Later changes follow as they come (room.ts save, script, grimoire).
	const script = await ctx.storage.get<ScriptView>('script');
	if (script) send(ws, script);
	send(ws, townView(room));
	// The Storyteller's device sends the whole grimoire from now on, if it isn't already.
	tellAdminWatching(ctx);
}
