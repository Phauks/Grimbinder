/** Following one player (src/lib/core/sync/room-follow.ts): what their follower is sent as well. */
import {
	follow,
	followedBy,
	followsSeen,
	playerToFollow,
	stopFollowing
} from '../src/lib/core/sync/room-follow.ts';
import { loadRoomState } from '../src/lib/core/sync/room-state.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { blocksWriter } from './room-chat-blocks.ts';
import type { LiveRoom } from './room-live.ts';
import { sendNightGrimoire } from './room-night-grimoire.ts';
import { memberSockets, send } from './room-sockets.ts';

interface Asked {
	ctx: DurableObjectState;
	env: Parameters<typeof blocksWriter>[1];
}

/** Whether either of two people blocked the other, here or with their accounts. */
async function blockedEither({ ctx, env }: Asked, a: string, b: string): Promise<boolean> {
	const [one, other] = await Promise.all([
		blocksWriter(ctx, env, a, b),
		blocksWriter(ctx, env, b, a)
	]);
	return one || other;
}

/** Someone watching follows the player at `seatId`, or stops. Not past a block between the two. */
export async function followMessage(
	live: Pick<LiveRoom, 'ctx' | 'env' | 'load' | 'save'>,
	room: RoomState,
	ws: WebSocket,
	memberId: string,
	seatId: unknown
): Promise<void> {
	const { ctx, load, save } = live;
	if (seatId === undefined) {
		const stopped = stopFollowing(room, memberId, Date.now());
		return stopped === room ? undefined : save(stopped);
	}
	const player = playerToFollow(room, memberId, seatId);
	if (!player || (await blockedEither(live, player, memberId)))
		return send(ws, { type: 'follow-refused' });
	const now = await load();
	if (!now || playerToFollow(now, memberId, seatId) !== player)
		return send(ws, { type: 'follow-refused' });
	const next = follow(now, memberId, seatId, Date.now());
	await save(next);
	for (const socket of memberSockets(ctx, memberId))
		await sendNightGrimoire(ctx, next, memberId, socket);
}

/** Someone who follows `player` now, and may be sent what a writer writes to them. */
export interface Reader {
	follower: string;
	player: string;
}

/** The followers who may read what `writer` writes: a block between the two holds it back. */
export async function readersOf(live: Asked, room: RoomState, writer: string): Promise<Reader[]> {
	const readers = followsSeen(room).filter((f) => f.seatId && f.follower !== writer);
	const held = await Promise.all(readers.map((f) => blockedEither(live, f.follower, writer)));
	// Asking takes a moment, in which someone may have stopped.
	const now = readers.length && loadRoomState(await live.ctx.storage.get<RoomState>('room'));
	return readers.filter(
		({ follower, player }, i) => !held[i] && !!now && followedBy(now, follower)?.memberId === player
	);
}

/** Of `followers`, who got a line as `people`'s, those who still follow one of them. */
export function stillFollowing(
	room: RoomState,
	followers: readonly string[],
	people: readonly string[]
): string[] {
	return followers.filter((id) => {
		const player = followedBy(room, id);
		return !!player && people.includes(player.memberId);
	});
}
