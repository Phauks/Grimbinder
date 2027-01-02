/**
 * A game's clocks wait while nobody is in the room (plan M259): time that goes by between the last
 * device leaving and the first one back isn't the players'.
 */
import { partyAfter } from '../src/lib/core/sync/room-party.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { hostConnected, presentMembers } from './room-sockets.ts';
import type { RoomTable } from './room-table.ts';

/** When the room was last left empty. */
export const LEFT_AT = 'left-at';
/** A page that loads again, or a connection that drops, is nobody leaving. */
const AWAY_MS = 5 * 60 * 1000;

const empty = (ctx: DurableObjectState, but: WebSocket): boolean =>
	!hostConnected(ctx, but) && !presentMembers(ctx, but).size;

/** Notes when the last device of a game's people goes. */
export async function noteLeft(ctx: DurableObjectState, going: WebSocket): Promise<void> {
	// Nothing is stored for a room that was just deleted, or went to rest: its devices go then.
	if (empty(ctx, going) && (await ctx.storage.get('room')))
		await ctx.storage.put(LEFT_AT, Date.now());
}

/**
 * The room as it was left, for the first device to say hello: a table's clocks stand still, for
 * people to start again, and a party's, which nobody can stop or start in some games, go on.
 */
export async function backIn(
	ctx: DurableObjectState,
	table: RoomTable,
	room: RoomState,
	first: WebSocket
): Promise<RoomState> {
	if (!empty(ctx, first)) return room;
	const left = await ctx.storage.get<number>(LEFT_AT);
	const now = Date.now();
	if (left === undefined || now - left < AWAY_MS) return room;
	// From now on, as whoever says hello may not be let in.
	await ctx.storage.put(LEFT_AT, now);
	await table.pauseClocks(room, left);
	return partyAfter(room, left, now);
}
