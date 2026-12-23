/** What admins ask of a room: how it stands on Live games, and what a report of it is about. */
import { liveGame, type LiveGame } from '../src/lib/core/sync/live-games.ts';
import type { RoomState, ScriptView } from '../src/lib/core/sync/room.ts';
import { reportedAccount } from './room-accounts.ts';
import { gamesRun } from './room-ledger.ts';
import { listedName } from './room-listing.ts';
import { hostConnected, presentMembers } from './room-sockets.ts';

/** What Live games shows of a room that expires once nothing was heard from it for `idle`. */
export async function roomLiveGame(
	ctx: DurableObjectState,
	room: RoomState | undefined,
	code: string,
	idle: number,
	opened?: number
): Promise<LiveGame | undefined> {
	if (!room) return undefined;
	const script = await ctx.storage.get<ScriptView>('script');
	const expires = await ctx.storage.getAlarm();
	return liveGame(code, room, script?.script, {
		phones: presentMembers(ctx).size,
		storyteller: hostConnected(ctx),
		games: await gamesRun(ctx.storage),
		active: expires === null ? Date.now() : expires - idle,
		...(opened === undefined ? {} : { opened })
	});
}

/** The room's name on Public games, and the account a report of it is about (report-about.ts). */
export async function reportedRoom(
	ctx: DurableObjectState,
	room: RoomState | undefined,
	requester?: string,
	person?: string
): Promise<{ name: string; account?: string } | undefined> {
	if (!room) return undefined;
	const account = await reportedAccount(ctx, room, requester, person);
	return { name: (await listedName(ctx.storage)) ?? '', ...(account && { account }) };
}
