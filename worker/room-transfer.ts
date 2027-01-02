/**
 * A room's transfer to another Storyteller's device (core/sync/room-transfer.ts): the device
 * taking over says hello as `claim` with its new host key, checks the code, then asks to take
 * the room, and the Storyteller's device allows it or turns it down. Or the Storyteller hands
 * it to a friend in the room (plan F14), whose signed-in device takes it with no code.
 * Kept apart from room.ts so each stays a readable size.
 */
import { sha256Hex as sha256 } from '../src/lib/core/codes/hash.ts';
import {
	askTransfer,
	checkTransfer,
	closeTransfer,
	completeTransfer,
	dropAsk,
	liveTransfer,
	offeredTransfer,
	offerTransfer,
	offerTransferToMember,
	openTransfer,
	transferDetails,
	TRANSFER_CODE_LENGTH,
	type ClientMessage,
	type GrimoireView,
	type RoomState,
	type TransferAsk
} from '../src/lib/core/sync/room.ts';
import {
	givesUpSeat,
	mayStandIn,
	storytellerBack,
	withoutOldCopy,
	withStandInCopy
} from '../src/lib/core/sync/room-stand-in.ts';
import { signEarlier } from '../src/lib/core/sync/room-messages.ts';
import { addStoryteller, runsRoom } from '../src/lib/core/sync/room-storytellers.ts';
import { STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { AccountEnv } from './account/objects.ts';
import { friendBook, type FriendsEnv } from './friends/routes.ts';
import { accountOfSpeaker, accountPhones, socketAccount } from './room-accounts.ts';
import { newStoryteller } from './room-chat.ts';
import { refusesRunner } from './room-listing.ts';
import { setSlowNewsAddress } from './room-slow-news.ts';
import { askForGame, tellStorytellers } from './room-storytellers.ts';
import { closeSocket, send, type Attachment } from './room-sockets.ts';

/** The game on the table, sent while a transfer brings it (kept apart from Grim view's copy). */
const TRANSFER_GAME = 'transfer-grimoire';
/** The game's, kept for whoever the players choose to run it (core/sync/room-stand-in.ts). */
const STAND_IN_GAME = 'stand-in-grimoire';

const CODE = new RegExp(`^[0-9]{${TRANSFER_CODE_LENGTH}}$`);

/** What the room lends a transfer: its sockets and storage, friend books, how it loads and saves. */
export interface TransferRoom {
	ctx: DurableObjectState;
	env: Pick<FriendsEnv, 'FRIEND_BOOKS' | 'DATA'> & AccountEnv;
	load(): Promise<RoomState | undefined>;
	save(room: RoomState): Promise<void>;
}

type HostTransferMessage = Extract<
	ClientMessage,
	{ type: 'open-transfer' | 'close-transfer' | 'answer-transfer' | 'offer-transfer' }
>;

/** A transfer message from the Storyteller's device (`ws`): open, close, answer or hand over. */
export async function hostTransfer(
	host: TransferRoom,
	ws: WebSocket,
	room: RoomState,
	message: HostTransferMessage
): Promise<void> {
	if (message.type === 'answer-transfer') return answerTransfer(host, room, message.allow);
	if (message.type === 'offer-transfer') return offerToFriend(host, ws, room, message.to);
	if (message.type === 'close-transfer') {
		const next = closeTransfer(room);
		await closeTransferGame(next, host.ctx.storage);
		return host.save(next);
	}
	const now = Date.now();
	const { codeHash, bringGame, together, town } = message;
	const open = openTransfer(room, codeHash, bringGame, now, together, town);
	const next = message.to === undefined ? open : offerTransferToMember(open, message.to, now);
	const phones = message.to === undefined ? [] : memberPhones(host.ctx, message.to);
	// Handed to someone who has left, or has no name: nothing opens, and this device hears so.
	if (message.to !== undefined && (next === open || !phones.length))
		return send(ws, { type: 'transfer-offer-refused' });
	// Handed to a member with the game: their phone is asked once the game is here to give
	// (keepsTransferGame), so a quick yes never takes the room without it.
	const waits = message.to !== undefined && next.transfer?.bringGame;
	if (waits) await host.ctx.storage.delete(TRANSFER_GAME);
	else await closeTransferGame(next, host.ctx.storage);
	await host.save(next);
	if (!waits) for (const phone of phones) send(phone, { type: 'transfer-offer' });
}

/** The phones connected now as this member of the room. */
function memberPhones(ctx: DurableObjectState, memberId: string): WebSocket[] {
	return ctx.getWebSockets().filter((socket) => {
		const who = socket.deserializeAttachment() as Attachment | null;
		return who?.role === 'player' && who.memberId === memberId;
	});
}

/** A device taking the room over, as its socket says. */
type Claimant = Extract<Attachment, { role: 'claim' }>;

/** Whether the two accounts are friends, each in the other's book. */
async function mutualFriends(host: TransferRoom, a: string, b: string): Promise<boolean> {
	try {
		const [one, two] = await Promise.all([
			friendBook(host.env, a).relationTo(b),
			friendBook(host.env, b).relationTo(a)
		]);
		return one.friend && two.friend;
	} catch {
		return false;
	}
}

/**
 * The Storyteller hands the open transfer to a friend in the room (plan F14): only when the
 * Storyteller's device is signed in, the friend is a friend both ways, and has a phone here
 * now. Their phones are told; anything else, the Storyteller's device hears it was refused.
 */
async function offerToFriend(
	host: TransferRoom,
	ws: WebSocket,
	room: RoomState,
	to: unknown
): Promise<void> {
	const mine = socketAccount(host.ctx, ws);
	const now = Date.now();
	const phones = mine && typeof to === 'string' && to !== mine ? accountPhones(host.ctx, to) : [];
	const ok =
		phones.length > 0 &&
		!!liveTransfer(room, now) &&
		(await mutualFriends(host, mine!, to as string));
	if (!ok) {
		send(ws, { type: 'transfer-offer-refused' });
		return;
	}
	// The room may have changed while that asked the friend books: read again, so nothing is lost.
	const latest = await host.load();
	if (!latest || !liveTransfer(latest, now)) return send(ws, { type: 'transfer-offer-refused' });
	await host.save(offerTransfer(latest, to, now));
	for (const phone of phones) send(phone, { type: 'transfer-offer' });
}

/**
 * A device the room was handed to, with no code: one signed in as that account (plan F14), or
 * the phone of the member it was handed to. The Storyteller already chose them, so `take-room` hands it over at once, through
 * the same steps as an allowed ask; the old device is let go as it is then.
 */
async function offeredClaim(
	host: TransferRoom,
	ws: WebSocket,
	{ keyHash, memberId }: Claimant,
	message: Extract<ClientMessage, { type: 'check-transfer' | 'take-room' }>,
	room: RoomState
): Promise<void> {
	const accountId = socketAccount(host.ctx, ws);
	const now = Date.now();
	const standsIn = mayStandIn(room, memberId, now);
	if (!standsIn && !offeredTransfer(room, { accountId, memberId }, now)) {
		send(ws, { type: 'transfer-refused', triesLeft: 0 });
		return;
	}
	if (message.type === 'check-transfer') {
		send(ws, { type: 'transfer', details: transferDetails(room, standsIn) });
		return;
	}
	if (standsIn) return handOver(host, room, ws, keyHash, STAND_IN_GAME, memberId);
	const name = 'name' in message ? message.name : undefined;
	await answerTransfer(host, askTransfer(room, keyHash, name), true);
}

/**
 * Keeps the Storyteller's latest grimoire for whoever the players choose while they are away. The
 * room, which says when it keeps one.
 */
export async function keepsStandInGame(
	ctx: DurableObjectState,
	room: RoomState,
	view: GrimoireView
): Promise<RoomState> {
	const next = withStandInCopy(room);
	if (next.standInCopy) await ctx.storage.put(STAND_IN_GAME, view);
	return next;
}

/**
 * Keeps the Storyteller's latest grimoire while an open transfer brings the game. The first one
 * asks the member the room is being handed to.
 */
export async function keepsTransferGame(
	ctx: DurableObjectState,
	room: RoomState,
	view: GrimoireView
): Promise<void> {
	if (!room.transfer?.bringGame) return;
	const to = room.transfer.offeredMember;
	const first = !!to && !(await ctx.storage.get(TRANSFER_GAME));
	await ctx.storage.put(TRANSFER_GAME, view);
	if (first) for (const phone of memberPhones(ctx, to)) send(phone, { type: 'transfer-offer' });
}

/** The game is over, or nobody may take it over any more: the room's copy of it goes. */
export async function dropOldCopy(
	room: RoomState,
	storage: DurableObjectStorage
): Promise<RoomState> {
	const next = withoutOldCopy(room);
	if (next !== room) await storage.delete(STAND_IN_GAME);
	return next;
}

/** The transfer ended or stopped bringing the game: its grimoire goes. */
export async function closeTransferGame(
	room: RoomState,
	storage: DurableObjectStorage
): Promise<void> {
	if (!room.transfer?.bringGame) await storage.delete(TRANSFER_GAME);
}

/** A device taking the room over says hello: it is told nothing until its code is right. */
export async function claimHello(ws: WebSocket, keyHash: string, member: unknown): Promise<void> {
	const own = typeof member === 'string' && (await sha256(member));
	ws.serializeAttachment({
		role: 'claim',
		keyHash,
		...(own ? { memberId: own.slice(0, 24) } : {})
	} satisfies Attachment);
}

/**
 * A message from a device taking over. `check-transfer` says whether the code is right (and
 * what comes with the room); `take-room` checks it again and asks the Storyteller's device,
 * which answers with `answer-transfer` (answerTransfer).
 */
export async function claimMessage(
	host: TransferRoom,
	ws: WebSocket,
	who: Claimant,
	message: ClientMessage,
	room: RoomState
): Promise<void> {
	if (message.type !== 'check-transfer' && message.type !== 'take-room') return;
	if (message.offer === true) return offeredClaim(host, ws, who, message, room);
	if (typeof message.code !== 'string' || !CODE.test(message.code)) return;
	const check = checkTransfer(room, await sha256(message.code), Date.now());
	if (!check.ok) {
		if (check.room !== room) {
			await host.save(check.room);
			await closeTransferGame(check.room, host.ctx.storage);
		}
		send(ws, { type: 'transfer-refused', triesLeft: check.triesLeft });
		return;
	}
	if (message.type === 'check-transfer') {
		send(ws, { type: 'transfer', details: transferDetails(room) });
		return;
	}
	await host.save(askTransfer(room, who.keyHash, message.name));
}

/** The asking device's socket, while it is still connected. */
function askingSocket(host: TransferRoom, keyHash: string): WebSocket | undefined {
	return host.ctx.getWebSockets().find((socket) => {
		const who = socket.deserializeAttachment() as Attachment | null;
		return who?.role === 'claim' && who.keyHash === keyHash;
	});
}

/**
 * The Storyteller's answer. Allowed, and the transfer still live, the host key changes hands:
 * the old Storyteller's device is told and let go, Grim view ends, and the new one
 * gets the game when it comes along, then reconnects as the host. Turned down, the asking
 * device is told and the transfer stays open.
 */
export async function answerTransfer(
	host: TransferRoom,
	room: RoomState,
	allow: unknown
): Promise<void> {
	const asking = room.transfer?.asking;
	if (!asking) return;
	const ws = askingSocket(host, asking.keyHash);
	if (allow !== true || !ws || !liveTransfer(room, Date.now())) {
		if (ws) send(ws, { type: 'transfer-denied' });
		await host.save(dropAsk(room));
		return;
	}
	if (room.transfer?.together) return joinStorytellers(host, room, ws, asking);
	await handOver(host, room, ws, asking.keyHash, room.transfer?.bringGame && TRANSFER_GAME);
}

/**
 * The room is the device's at `ws` now, with the game kept under `kept` when one comes along;
 * `chosen` is who the players chose while the Storyteller was away.
 */
async function handOver(
	host: TransferRoom,
	room: RoomState,
	ws: WebSocket,
	keyHash: string,
	kept: string | false | undefined,
	chosen?: string
): Promise<void> {
	const game = kept ? await host.ctx.storage.get<GrimoireView>(kept) : undefined;
	const slow = room.public?.slow;
	if (kept === STAND_IN_GAME && !game) return send(ws, { type: 'transfer-refused', triesLeft: 0 });
	for (const socket of host.ctx.getWebSockets()) {
		const who = socket.deserializeAttachment() as Attachment | null;
		if (who?.role === 'host') {
			send(socket, { type: 'handed-over' });
			closeSocket(socket, 4409, 'Room transferred');
		}
	}
	await host.ctx.storage.delete([TRANSFER_GAME, 'grimoire']);
	// Whoever ran it until now hears no more of it.
	await setSlowNewsAddress(host.ctx, STORYTELLER, undefined);
	const old = await accountOfSpeaker(host.ctx, STORYTELLER);
	// Their own other device still has their chats; anyone else running the game never gets them.
	const same = !!old && old === socketAccount(host.ctx, ws);
	if (!same) newStoryteller(host.ctx);
	const from = chosen ? givesUpSeat(room, chosen) : room;
	await host.save(storytellerBack(completeTransfer(from, keyHash, { same, chosen })));
	send(ws, {
		type: 'transferred',
		...(game ? { grimoire: game.grimoire, ...(slow ? { slow } : {}) } : {})
	});
	closeSocket(ws, 1000, 'Room transferred');
}

/**
 * The device at `ws` runs the room from now on, beside the Storytellers there. The game comes to
 * it as the one they share, once it says hello as one of them (room-storytellers.ts).
 */
async function joinStorytellers(
	host: TransferRoom,
	room: RoomState,
	ws: WebSocket,
	{ keyHash, name }: TransferAsk
): Promise<void> {
	const { memberId } = ws.deserializeAttachment() as Claimant;
	const now = Date.now();
	if (await refusesRunner(host, ws)) {
		send(ws, { type: 'transfer-denied', adults: true });
		return host.save(dropAsk(room));
	}
	const first = room.severalRan ? undefined : await accountOfSpeaker(host.ctx, STORYTELLER);
	const signed = signEarlier(closeTransfer(room), first);
	const next = addStoryteller(signed, { keyHash, name, memberId }, now);
	await host.ctx.storage.delete(TRANSFER_GAME);
	await host.save(next);
	if (!runsRoom(next, keyHash)) return send(ws, { type: 'transfer-denied' });
	const game = room.townGames?.[room.transfer?.town ?? 0];
	send(ws, { type: 'transferred', together: true, ...(game && { game }) });
	closeSocket(ws, 1000, 'Joined the Storytellers');
	tellStorytellers(host.ctx, next);
	await askForGame(host.ctx, next);
}

/** The asking device went before the Storyteller answered: the question goes too. */
export async function claimGone(host: TransferRoom, room: RoomState, keyHash: string) {
	if (room.transfer?.asking?.keyHash === keyHash) await host.save(dropAsk(room));
}
