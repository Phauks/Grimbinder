/** What a player's device asks of the room. */
import {
	castScriptBallot,
	castVote,
	leaveRoom,
	partyAct,
	receiveFeedback,
	reportPicture,
	roleSeen,
	sendMessage,
	setLook,
	setName,
	sitWish,
	takeCount,
	travellerPickMessage,
	type ClientMessage,
	type RoomState
} from '../src/lib/core/sync/room.ts';
import { setRoomPushAddress } from './push.ts';
import { cryptoRandom } from './random.ts';
import { keepFeedback } from './room-accounts.ts';
import { writesSuspended } from './room-listing.ts';
import type { LiveRoom } from './room-live.ts';
import { closeSocket, memberSockets, send, sendToRoles, type Attachment } from './room-sockets.ts';

/** Player `id`'s message. */
export async function playerSays(
	live: LiveRoom,
	ws: WebSocket,
	id: string,
	message: ClientMessage,
	room: RoomState
): Promise<void> {
	const { ctx, env } = live;
	/** Saves what the message made of the room; nothing is sent when it changed nothing. */
	const change = async (next: RoomState) => {
		if (next !== room) await live.save(next);
	};
	switch (message.type) {
		case 'request':
			return live.save(setName(room, id, message));
		case 'leave':
			// Gone from the room, not turned into a spectator (Trevor, 2026-11-16).
			for (const socket of memberSockets(ctx, id)) closeSocket(socket, 1000, 'Left');
			return live.save(leaveRoom(room, id));
		case 'look': {
			const avatars = await ctx.storage.get<Record<string, string>>('avatars');
			return change(setLook(room, id, message, avatars?.[id]));
		}
		case 'report-picture':
			return change(reportPicture(room, id, message.seatId, Date.now()));
		case 'message':
			return messageStoryteller(live, ws, id, message, room);
		case 'vote':
			return live.save(castVote(room, id, message.voteId, message.choice));
		case 'feedback': {
			const { gameId, feedback } = message;
			const next = receiveFeedback(room, id, gameId, feedback, crypto.randomUUID());
			ctx.waitUntil(keepFeedback(ctx, env, next, Date.now()));
			return live.save(next);
		}
		case 'script-ballot':
			return live.save(castScriptBallot(room, id, message.voteId, message.choices, Date.now()));
		case 'role-seen':
			return change(roleSeen(room, id));
		case 'count':
			return change(takeCount(room, id, message.number, message.free));
		case 'hold-traveller':
		case 'confirm-traveller':
			// A refused tap changes nothing: the hold that beat it was already sent to every phone.
			return change(travellerPickMessage(room, message, id));
		case 'sit':
		case 'claim-seat':
		case 'leave-seat': {
			// Passed on to the Storyteller's device, which seats them on the board (plan J38).
			const wish = sitWish(room, id, message);
			if (wish) sendToRoles(ctx, ['host'], wish);
			return;
		}
		case 'party-act':
			return change(partyAct(room, { memberId: id }, message.action, cryptoRandom, Date.now()));
		case 'push':
			return setRoomPushAddress(ctx.storage, id, message.address);
		case 'showing': {
			// Read afresh: `voice` may have been set since the message arrived.
			const now = ws.deserializeAttachment() as Extract<Attachment, { role: 'player' }>;
			ws.serializeAttachment({ ...now, showing: message.on === true } satisfies Attachment);
		}
	}
}

/**
 * Sends a message on to the Storyteller. The phone hears only whether it arrived, never what it
 * said (Trevor, 2026-10-28: "no message log", but "a confirmation message that a message has
 * been sent").
 */
async function messageStoryteller(
	live: LiveRoom,
	ws: WebSocket,
	id: string,
	message: Extract<ClientMessage, { type: 'message' }>,
	room: RoomState
): Promise<void> {
	const { text, consult, replyTo } = message;
	const next = (await writesSuspended(live, ws))
		? room
		: sendMessage(room, id, text, Date.now(), crypto.randomUUID(), consult, replyTo);
	const delivered = next !== room;
	if (delivered) await live.save(next);
	send(ws, { type: 'message-delivered', delivered });
}
