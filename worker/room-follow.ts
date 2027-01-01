/** Following one player (src/lib/core/sync/room-follow.ts): what their follower is sent as well. */
import {
	follow,
	followedBy,
	followersOf,
	followsSeen,
	playerToFollow,
	shares,
	stopFollowing
} from '../src/lib/core/sync/room-follow.ts';
import { readFollowedNotes } from '../src/lib/core/sync/follow-notes.ts';
import { loadRoomState } from '../src/lib/core/sync/room-state.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { blocksWriter } from './room-chat-blocks.ts';
import type { LiveRoom } from './room-live.ts';
import { sendNightGrimoire } from './room-night-grimoire.ts';
import { memberSockets, send } from './room-sockets.ts';

export interface Asked {
	ctx: DurableObjectState;
	env: Parameters<typeof blocksWriter>[1];
}

/** Whether either of two people blocked the other, here or with their accounts. */
export async function blockedEither({ ctx, env }: Asked, a: string, b: string): Promise<boolean> {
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

/** `player`'s notes and guesses go on to the followers who get them, and are kept nowhere. */
export function passFollowNotes(
	ctx: DurableObjectState,
	room: RoomState,
	player: string,
	sent: unknown
): void {
	const followers = followersOf(room, player, 'notes');
	if (!followers.length) return;
	const notes = readFollowedNotes(sent);
	for (const follower of followers)
		for (const socket of memberSockets(ctx, follower))
			send(socket, { type: 'follow-notes', notes });
}

/** A follower's device just opened: the player's own is asked for their notes. */
export function askFollowNotes(ctx: DurableObjectState, room: RoomState, follower: string): void {
	const player = followedBy(room, follower)?.memberId;
	if (player === undefined || !shares(room, player, 'notes')) return;
	for (const socket of memberSockets(ctx, player)) send(socket, { type: 'follow-notes-wanted' });
}

/** Someone who follows `player` now, and may be sent what a writer writes to them. */
export interface Reader {
	follower: string;
	player: string;
	/** The player lets them read private messages too. */
	privately: boolean;
}

/** The followers who may read what `writer` writes: a block between the two holds it back. */
export async function readersOf(live: Asked, room: RoomState, writer: string): Promise<Reader[]> {
	const readers = followsSeen(room).filter((f) => f.seatId && f.follower !== writer);
	const held = await Promise.all(readers.map((f) => blockedEither(live, f.follower, writer)));
	// Asking takes a moment, in which someone may have stopped.
	const now = readers.length && loadRoomState(await live.ctx.storage.get<RoomState>('room'));
	return readers.flatMap(({ follower, player }, i) =>
		!held[i] && now && followedBy(now, follower)?.memberId === player
			? [{ follower, player, privately: shares(now, player, 'messages') }]
			: []
	);
}

/**
 * Of `followers`, who got a line as `people`'s, those who still follow one of them, and still
 * read their private messages when it is one.
 */
export function stillFollowing(
	room: RoomState,
	followers: readonly string[],
	people: readonly string[],
	isPrivate = false
): string[] {
	return followers.filter((id) => {
		const player = followedBy(room, id);
		if (!player || !people.includes(player.memberId)) return false;
		return !isPrivate || shares(room, player.memberId, 'messages');
	});
}
