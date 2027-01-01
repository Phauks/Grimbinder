/**
 * The Grimoire a player looks at for their night step (the Spy, the Widow; room-night-info.ts):
 * a copy as it was when the Storyteller gave it, kept apart from the room as it is large, sent to
 * that player's own device and whoever follows them (room-follow.ts), and deleted once they close it, it is taken back or it is day.
 */
import {
	isSharedGrimoire,
	openNightGrimoires,
	type ClientMessage,
	type NightGrimoireView,
	type RoomState
} from '../src/lib/core/sync/room.ts';
import { followedBy, followersOf } from '../src/lib/core/sync/room-follow.ts';
import { memberSockets, send } from './room-sockets.ts';

const PREFIX = 'night-grimoire:';

/** Deletes every copy whose player no longer looks at it. */
export async function dropNightGrimoires(ctx: DurableObjectState, room: RoomState): Promise<void> {
	const open = new Set(openNightGrimoires(room).map(({ id }) => `${PREFIX}${id}`));
	const kept = await ctx.storage.list({ prefix: PREFIX });
	const gone = [...kept.keys()].filter((key) => !open.has(key));
	if (gone.length) await ctx.storage.delete(gone);
}

/** After `message` changed what players are given: the Grimoire it carried goes to its player. */
export async function giveNightInfo(
	ctx: DurableObjectState,
	room: RoomState,
	message: ClientMessage
): Promise<void> {
	await dropNightGrimoires(ctx, room);
	if (message.type !== 'night-info' || !isSharedGrimoire(message.grimoire)) return;
	const to = openNightGrimoires(room).find(({ id }) => id === message.id);
	if (!to) return;
	const view: NightGrimoireView = {
		type: 'night-grimoire',
		id: to.id,
		grimoire: message.grimoire
	};
	await ctx.storage.put(`${PREFIX}${to.id}`, view);
	for (const who of [to.memberId, ...followersOf(room, to.memberId)])
		for (const socket of memberSockets(ctx, who)) send(socket, view);
}

/** The Grimoire `memberId` is looking at, or the player they follow, for a device of theirs that has just joined. */
export async function sendNightGrimoire(
	ctx: DurableObjectState,
	room: RoomState,
	memberId: string,
	ws: WebSocket
): Promise<void> {
	const player = followedBy(room, memberId)?.memberId ?? memberId;
	const open = openNightGrimoires(room).find((item) => item.memberId === player);
	const view = open && (await ctx.storage.get<NightGrimoireView>(`${PREFIX}${open.id}`));
	if (view) send(ws, view);
}
