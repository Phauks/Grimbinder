/** A device's first message, its hello: the room checks who it is and lets it in, or doesn't. */
import { countRoom } from './usage/count.ts';
import { sha256Hex as sha256 } from '../src/lib/core/codes/hash.ts';
import {
	isRemoved,
	join,
	mustWait,
	noLongerUnasked,
	setInbox,
	setNewestBuild,
	setStorytellerBuild,
	setWaitingHost,
	supportsProtocol,
	type ClientMessage,
	type RoomState
} from '../src/lib/core/sync/room.ts';
import { coStoryteller, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import { storytellerBack, storytellerLeft } from '../src/lib/core/sync/room-stand-in.ts';
import { linkAccount, notePresence } from './room-accounts.ts';
import { refusesNewcomer, sendListing } from './room-listing.ts';
import type { LiveRoom } from './room-live.ts';
import { movedAway } from './room-move.ts';
import {
	closeSocket,
	hostConnected,
	presentMembers,
	refuse,
	refuseMoved,
	refuseNoRoom,
	refuseRemoved,
	send,
	tellAdminWatching,
	type Attachment
} from './room-sockets.ts';
import { severalTowns } from '../src/lib/core/sync/room-game-towns.ts';
import { runsRoom, storytellerId } from '../src/lib/core/sync/room-storytellers.ts';
import { sendGames, tellGameTowns, tellHostTown } from './room-game-towns.ts';
import { tellStorytellers } from './room-storytellers.ts';
import { pageHello } from './room-stream-messages.ts';
import { voiceRosterChanged } from './room-voice.ts';
import { tellTowns, welcomeTown } from './room-towns.ts';
import { claimHello } from './room-transfer.ts';
import { holdsHostKey, tellWaiting, waitAtDoor } from './room-waiting.ts';
import { welcomePlayers } from './room-welcome.ts';

type Hello = Extract<ClientMessage, { type: 'hello' }>;

const KEY_PATTERN = /^[0-9a-f]{32,128}$/;

export async function hello(
	live: LiveRoom,
	ws: WebSocket,
	message: Hello,
	room: RoomState
): Promise<void> {
	if (typeof message.key !== 'string' || !KEY_PATTERN.test(message.key)) return;
	if (!supportsProtocol(message.protocol)) return refuse(ws, 'too-old', 4426, 'Update the app');
	const hash = await sha256(message.key);
	switch (message.role) {
		case 'host':
			return storytellerHello(live, ws, message, room, hash);
		case 'claim':
			return claimHello(ws, hash, message.member);
		case 'stream':
			return pageHello(live, ws, room, hash);
		case 'town':
			return welcomeTown(live.ctx, ws, room, hash, message);
		default:
			return playerHello(live, ws, message, room, hash.slice(0, 24));
	}
}

async function storytellerHello(
	live: LiveRoom,
	ws: WebSocket,
	message: Hello,
	room: RoomState,
	hash: string
): Promise<void> {
	const { ctx, env } = live;
	if (hash === room.formerHost) {
		// It went to someone else while this device was away.
		send(ws, { type: 'handed-over' });
		return closeSocket(ws, 4409, 'Room transferred');
	}
	if (!runsRoom(room, hash)) return refuse(ws, 'not-host', 4403, 'Not the Storyteller');
	if (await movedAway(ctx, hash, message.place)) return refuseMoved(ws);
	const id = storytellerId(hash);
	const co = id !== storytellerId(room.hostKeyHash);
	const town = Math.max(0, room.townGames?.indexOf(message.game ?? '') ?? 0);
	const who: Attachment = { role: 'host', id, ...(co && { co }), ...(town && { inTown: town }) };
	ws.serializeAttachment(who);
	await linkAccount(ctx, ws, co ? coStoryteller(id) : STORYTELLER);
	await countRoom(ctx, env, ws);
	ctx.waitUntil(notePresence(ctx, env, ws, true).catch(() => {}));
	// Phones built before the Storyteller's app hear of it, and look for the update.
	// Its app says whether it shows players' messages; phones offer to send one only then.
	const back = storytellerBack(room);
	const built = setInbox(setStorytellerBuild(back, message.builtAt), message.inbox);
	if (built !== room) await live.save(built);
	else live.followPro();
	if (severalTowns(built)) {
		tellGameTowns(ctx, built, ws);
		// Their part of the call is that of the town they came back to.
		ctx.waitUntil(voiceRosterChanged(live, built));
	}
	tellHostTown(ctx, ws, built, town);
	tellStorytellers(ctx, built);
	await sendGames(ctx, ws, built);
	ctx.waitUntil(tellWaiting(live, built));
	await tellTowns(ctx, { to: ws });
	tellAdminWatching(ctx, { to: ws });
	await sendListing(ctx.storage, ws);
}

async function playerHello(
	live: LiveRoom,
	ws: WebSocket,
	message: Hello,
	before: RoomState,
	memberId: string
): Promise<void> {
	if (await movedAway(live.ctx, memberId, message.place)) return refuseMoved(ws);
	// Removed by the Storyteller for this game (plan J37): turned away until let back in.
	if (isRemoved(before, memberId)) return refuseRemoved(ws);
	if (await refusesNewcomer(live, ws, before, memberId, message)) return;
	const runs = await holdsHostKey(before, message.host);
	// Others may have joined while that asked this phone's account: read again, so they stay.
	const now = await live.load();
	if (!now) return refuseNoRoom(ws);
	const room = noLongerUnasked(now, memberId);
	if (!runs && mustWait(room, memberId)) return waitAtDoor(live, ws, room, memberId, message);
	const joined = join(room, memberId, presentMembers(live.ctx));
	if (!joined) return refuse(ws, 'room-full', 4429, 'Room full');
	// A phone built after the Storyteller's app tells it there is an update to look for.
	const waits = runs ? setWaitingHost(joined, memberId) : joined;
	// The Storyteller may have gone before the game was on the table, with nothing noted then.
	const known = hostConnected(live.ctx) ? waits : storytellerLeft(waits, Date.now());
	const here = setNewestBuild(known, message.builtAt);
	return welcomePlayers(live, here, [{ ws, memberId }]);
}
