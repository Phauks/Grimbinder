/** What a player's device asks of the room. */
import {
	castScriptBallot,
	castVote,
	leaveRoom,
	partyAct,
	receiveFeedback,
	reportPicture,
	roleSeen,
	setLook,
	setName,
	sitWish,
	takeCount,
	travellerPickMessage,
	type ClientMessage,
	type RoomState
} from '../src/lib/core/sync/room.ts';
import { agreeToFollowers, chooseShare, refuseFollower } from '../src/lib/core/sync/room-follow.ts';
import { agreeStandIn, offerStandIn } from '../src/lib/core/sync/room-stand-in.ts';
import { setRoomPushAddress } from './push.ts';
import { setSlowNewsAddress } from './room-slow-news.ts';
import { cryptoRandom } from './random.ts';
import { keepFeedback } from './room-accounts.ts';
import { askFollowNotes, followMessage, passFollowNotes } from './room-follow.ts';
import { guessMessage } from './room-guesses.ts';
import { refusesRunner } from './room-listing.ts';
import type { LiveRoom } from './room-live.ts';
import { playerMessage } from './room-message.ts';
import {
	closeSocket,
	hostConnected,
	memberSockets,
	presentMembers,
	send,
	sendToRoles,
	type Attachment
} from './room-sockets.ts';

/** Player `id` offers to run the game while its Storyteller is away, or takes that back. */
async function offersToRun(live: LiveRoom, ws: WebSocket, id: string, on: unknown): Promise<void> {
	if (on === true && (await refusesRunner(live, ws))) return send(ws, { type: 'stand-in-refused' });
	// Read again, as the check asks the account.
	const room = await live.load();
	const next = room && offerStandIn(room, id, on, Date.now(), presentMembers(live.ctx));
	if (next && next !== room) await live.save(next);
}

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
			return live.save(leaveRoom(room, id, hostConnected(ctx)));
		case 'look': {
			const avatars = await ctx.storage.get<Record<string, string>>('avatars');
			return change(setLook(room, id, message, avatars?.[id]));
		}
		case 'report-picture':
			return change(reportPicture(room, id, message.seatId, Date.now()));
		case 'report-laurel':
			return change(reportPicture(room, id, message.seatId, Date.now(), 'laurel'));
		case 'message':
			return playerMessage(live, ws, room, id, message);
		case 'guess':
			return guessMessage(ctx, room, id, message);
		case 'follow':
			return followMessage(live, room, ws, id, message.seatId);
		case 'followers':
			return change(agreeToFollowers(room, id, message.on));
		case 'follower-share':
			return change(chooseShare(room, id, message.what, message.on));
		case 'follow-notes':
			return passFollowNotes(ctx, room, id, message.notes);
		case 'follow-notes-wanted':
			return askFollowNotes(ctx, room, id);
		case 'follower-stop':
			return change(refuseFollower(room, id, message.memberId, Date.now()));
		case 'stand-in':
			return offersToRun(live, ws, id, message.on);
		case 'stand-in-agree':
			return change(agreeStandIn(room, id, message.to, message.on, Date.now()));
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
			return message.slow
				? setSlowNewsAddress(ctx, id, message.address)
				: setRoomPushAddress(ctx.storage, id, message.address);
		case 'showing': {
			// Read afresh: `voice` may have been set since the message arrived.
			const now = ws.deserializeAttachment() as Extract<Attachment, { role: 'player' }>;
			ws.serializeAttachment({ ...now, showing: message.on === true } satisfies Attachment);
		}
	}
}
