/** What the Storyteller's device tells the room to do. */
import {
	canCallTown,
	closeScriptVote,
	closeVote,
	countOffMessage,
	endScriptVote,
	gameOver,
	grimViewersOf,
	isScript,
	isSharedGrimoire,
	judgePicture,
	letBackIn,
	openScriptVote,
	openVote,
	partyHostMessage,
	publishTable,
	removeMember,
	reopenGame,
	seat,
	setChoosing,
	setGrimViewers,
	setRoles,
	setSeatingOpen,
	setSpectatorMessages,
	showScriptVoteTally,
	travellerPickMessage,
	unseat,
	type ClientMessage,
	type GrimoireView,
	type RoomState
} from '../src/lib/core/sync/room.ts';
import type { LedgerGame } from '../src/lib/core/sync/game-ledger.ts';
import { isTownsGame } from '../src/lib/core/sync/room-game-towns.ts';
import { setFollowing } from '../src/lib/core/sync/room-follow.ts';
import { setSpectators } from '../src/lib/core/sync/room-spectators.ts';
import { recordGame } from './friends/routes.ts';
import { cryptoRandom } from './random.ts';
import { restartStorytellers, roomPlayers } from './room-accounts.ts';
import { roomScriptView } from './room-files.ts';
import { dropAvatarPicture } from './room-image-store.ts';
import { followSlowGame, moveSlowEnd } from '../src/lib/core/sync/slow-room.ts';
import { noteGameOver, notePublished, sendFinished } from './room-ledger.ts';
import type { LiveRoom } from './room-live.ts';
import { setSlowNewsAddress } from './room-slow-news.ts';
import { speakerOf } from './room-voice-sockets.ts';
import { dropNightGrimoires } from './room-night-grimoire.ts';
import { offeredMessage } from './room-pack-store.ts';
import { dropReveal, revealMessage } from './room-reveal.ts';
import {
	memberSockets,
	presentMembers,
	refuseRemoved,
	sendText,
	sendToRoles,
	type Attachment
} from './room-sockets.ts';
import { sendSharedGame } from './room-storytellers.ts';
import { callTown, callTownSound, playTownSound } from './room-town.ts';
import { hostTownMessage } from './room-towns.ts';
import { hostTransfer, keepsStandInGame, keepsTransferGame } from './room-transfer.ts';
import { voiceToTown } from './room-voice.ts';
import { townOfContext } from './town-context.ts';
import { keepStandInOff } from '../src/lib/core/sync/room-stand-in.ts';

type Message<T extends ClientMessage['type']> = Extract<ClientMessage, { type: T }>;

/** When each room's last Back to town call went out; forgotten if the room sleeps, which is fine. */
type Host = Extract<Attachment, { role: 'host' }>;

const lastCalls = new WeakMap<DurableObjectState, number>();

/** The Storyteller's message. */
export async function storytellerSays(
	live: LiveRoom,
	ws: WebSocket,
	message: ClientMessage,
	room: RoomState
): Promise<void> {
	const { ctx, env, save } = live;
	if (await hostTownMessage(ctx, message)) return;
	switch (message.type) {
		case 'publish':
			return publish(live, message, room);
		case 'push':
			return message.slow
				? setSlowNewsAddress(ctx, speakerOf(ws.deserializeAttachment() as Host), message.address)
				: undefined;
		case 'showing': {
			// Read afresh: `voice` may have been set since the message arrived.
			const now = ws.deserializeAttachment() as Host;
			return ws.serializeAttachment({ ...now, showing: message.on === true } satisfies Attachment);
		}
		case 'game-over':
			return endGame(live, message, room);
		case 'reopen-game': {
			const next = reopenGame(room, message.gameId);
			await dropReveal(ctx, next);
			await save(next);
			// Shared again by this device: the room's copy went when it was over.
			return next === room ? undefined : sendSharedGame(ctx, ws, next);
		}
		case 'reveal':
		case 'unreveal':
			return revealMessage(ctx, room, message);
		case 'script':
			return keepScript(ctx, message);
		case 'grim-viewers': {
			const next = setGrimViewers(room, message.members);
			// Nobody left with Grim view: the grimoire kept for them goes.
			if (!next.grimViewers) await ctx.storage.delete('grimoire');
			return save(next);
		}
		case 'grimoire':
			return passGrimoire(live, message, room);
		case 'stand-in-grimoire':
			return keepStandInGame(live, message, room);
		case 'grim-view':
			return showGrimoire(ctx, message, room);
		case 'open-transfer':
		case 'close-transfer':
		case 'answer-transfer':
		case 'offer-transfer':
			return hostTransfer(live, ws, room, message);
		case 'seat':
			return save(seat(room, message.memberId, message.seatId));
		case 'unseat':
			return save(unseat(room, message.memberId));
		case 'remove':
			for (const socket of memberSockets(ctx, message.memberId)) refuseRemoved(socket);
			return save(removeMember(room, message.memberId));
		case 'let-back-in':
			return save(letBackIn(room, message.memberId));
		case 'seating':
			return save(setSeatingOpen(room, message.open));
		case 'spectator-messages':
			return save(setSpectatorMessages(room, message.allow));
		case 'spectators':
			return save(setSpectators(room, message.allow));
		case 'following':
			return save(setFollowing(room, message.allow));
		case 'art':
		case 'sound-packs':
		case 'needs':
			return save(await offeredMessage(ctx.storage, room, message));
		case 'count-off':
		case 'end-count-off':
		case 'name-count':
			return save(countOffMessage(room, message));
		case 'open-traveller-pick':
		case 'close-traveller-pick':
		case 'traveller-for':
			return save(travellerPickMessage(room, message));
		case 'judge-picture':
			return judge(live, message, room);
		case 'open-vote':
			return save(openVote(room, message.voteId, message.options, message.ability));
		case 'close-vote':
			return save(closeVote(room));
		case 'choosing':
			return save(setChoosing(room, message.on));
		case 'open-script-vote': {
			const { voteId, kind, options, minutes, subject, showTally } = message;
			const now = Date.now();
			return save(openScriptVote(room, voteId, kind, options, minutes, now, subject, showTally));
		}
		case 'script-vote-tally':
			return save(showScriptVoteTally(room, message.show));
		case 'end-script-vote':
			return save(endScriptVote(room, Date.now()));
		case 'close-script-vote':
			return save(closeScriptVote(room));
		case 'roles':
			return save(setRoles(room, message));
		case 'call-town': {
			// Not kept: only phones here now hear it (plan U2). They ring first, as the call's own
			// change can wait behind others.
			const now = Date.now();
			if (canCallTown(lastCalls.get(ctx), now)) {
				lastCalls.set(ctx, now);
				callTown(ctx, env, callTownSound(message.sound));
			}
			const all = live.whole ?? live;
			const whole = live.whole ? await all.load() : room;
			return whole && voiceToTown(all, whole, townOfContext(ctx));
		}
		case 'town-sound':
			return playTownSound(ctx, message);
		case 'party':
		case 'party-start':
		case 'party-act':
		case 'party-close': {
			const id = () => crypto.randomUUID();
			return save(partyHostMessage(room, message, id, cryptoRandom, Date.now()));
		}
		case 'stage-ends':
			return save(moveSlowEnd(room, message.endsAt, Date.now()));
		case 'close':
			return live.close();
	}
}

/** The table as it is on the board now, of this game or a new one. */
async function publish(
	live: LiveRoom,
	message: Message<'publish'>,
	room: RoomState
): Promise<void> {
	const { ctx, env } = live;
	if (typeof message.gameId !== 'string' || !Array.isArray(message.state?.seats)) return;
	// A device that hasn't heard it is in another town now.
	if (!isTownsGame(room, message.gameId)) return;
	if (room.gameId !== message.gameId) await restartStorytellers(ctx);
	const table = keepStandInOff(room, publishTable(room, message, presentMembers(ctx)));
	const next = followSlowGame(table, Date.now());
	await dropReveal(ctx, next);
	await dropNightGrimoires(ctx, next);
	const code = await ctx.storage.get<string>('code');
	const here = presentMembers(ctx).size;
	sendToHistory(live, await notePublished(ctx.storage, env, code, next, here, Date.now()));
	await live.save(next);
}

async function endGame(
	live: LiveRoom,
	message: Message<'game-over'>,
	room: RoomState
): Promise<void> {
	const { ctx, env } = live;
	const { gameId, winner, reason, result } = message;
	const wasOver = room.ended?.gameId === gameId;
	const over = gameOver(room, gameId, winner, reason, result);
	const next = followSlowGame(over, Date.now());
	await dropNightGrimoires(ctx, next);
	const code = await ctx.storage.get<string>('code');
	sendToHistory(live, await noteGameOver(ctx.storage, env, code, next, Date.now()));
	// Its signed-in players remember each other (plan F3), once per game.
	if (!wasOver && next.ended && next.gameId) {
		const players = await roomPlayers(ctx, next);
		ctx.waitUntil(recordGame(env, next.gameId, players));
	}
	await live.save(next);
}

/** A finished game to the admins' history, after this message is answered. */
function sendToHistory({ ctx, env }: LiveRoom, game: LedgerGame | undefined): void {
	if (game) ctx.waitUntil(sendFinished(env, game));
}

/** Kept apart from the room, so the table's frequent changes don't resend it. */
async function keepScript(ctx: DurableObjectState, { script }: Message<'script'>): Promise<void> {
	if (!isScript(script)) return;
	const view = await roomScriptView(script);
	await ctx.storage.put('script', view);
	sendToRoles(ctx, ['player', 'town', 'admin'], view);
}

/** The whole grimoire: for a Room transfer that brings the game, and an admin watching. */
async function passGrimoire(
	{ ctx }: LiveRoom,
	{ grimoire }: Message<'grimoire'>,
	room: RoomState
): Promise<void> {
	if (!isSharedGrimoire(grimoire)) return;
	const view: GrimoireView = { type: 'grimoire', grimoire };
	// A transfer that brings the game keeps the latest for the device taking over.
	await keepsTransferGame(ctx, room, view);
	// An admin's copy is passed on and never stored.
	sendToRoles(ctx, ['admin'], view);
}

/** The grimoire for whoever the players choose while the Storyteller is away: only kept. */
async function keepStandInGame(
	{ ctx, save }: LiveRoom,
	{ grimoire }: Message<'stand-in-grimoire'>,
	room: RoomState
): Promise<void> {
	if (!isSharedGrimoire(grimoire)) return;
	const next = await keepsStandInGame(ctx, room, { type: 'grimoire', grimoire });
	if (next !== room) await save(next);
}

/** What Grim view shows, to the phones that have it. */
async function showGrimoire(
	ctx: DurableObjectState,
	{ grimoire }: Message<'grim-view'>,
	room: RoomState
): Promise<void> {
	const viewers = grimViewersOf(room);
	if (!isSharedGrimoire(grimoire) || !viewers.length) return;
	const view: GrimoireView = { type: 'grimoire', grimoire };
	// Kept for a phone with Grim view that joins later.
	await ctx.storage.put('grimoire', view);
	const text = JSON.stringify(view);
	for (const socket of ctx.getWebSockets()) {
		const to = socket.deserializeAttachment() as Attachment | null;
		if (to?.role === 'player' && viewers.includes(to.memberId)) sendText(socket, text);
	}
}

/** Keeps a reported picture, or takes it away. */
async function judge(
	{ ctx, save }: LiveRoom,
	{ hash, allow }: Message<'judge-picture'>,
	room: RoomState
): Promise<void> {
	const next = judgePicture(room, hash, allow);
	if (next === room) return;
	// A picture taken away is deleted, so no grim can load it again.
	const owner = room.members.find((m) => m.picture === hash && !allow);
	if (owner) await dropAvatarPicture(ctx.storage, hash, owner.memberId);
	await save(next);
}
