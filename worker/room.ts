import { isProgram, programConnects, programGone, programMessage } from './call-host.ts';
import { DurableObject } from 'cloudflare:workers';
import { sha256Hex as sha256 } from '../src/lib/core/codes/hash.ts';
import {
	canCallTown,
	castScriptBallot,
	castVote,
	closeScriptVote,
	endScriptVote,
	closeVote,
	gameOver,
	hostView,
	isRemoved,
	isScript,
	mustWait,
	setWaitingHost,
	isSharedGrimoire,
	letBackIn,
	leaveRoom,
	removeMember,
	join,
	judgePicture,
	reportPicture,
	sendMessage,
	setInbox,
	setSeatingOpen,
	setSpectatorMessages,
	nominationVoteMessage,
	nightInfoMessage,
	takeCount,
	countOffMessage,
	travellerPickMessage,
	sitWish,
	MAX_GRIMOIRE_BYTES,
	MAX_SCRIPT_BYTES,
	messageFits,
	openScriptVote,
	showScriptVoteTally,
	openVote,
	parseClientMessage,
	partyAct,
	partyHostMessage,
	setLook,
	playerView,
	publishTable,
	receiveFeedback,
	reopenGame,
	roleSeen,
	setRoles,
	seat,
	setName,
	setChoosing,
	grimViewersOf,
	setGrimViewers,
	setNewestBuild,
	setStorytellerBuild,
	supportsProtocol,
	townView,
	unseat,
	type GrimoireView,
	type RoomState,
	type ScriptView
} from '../src/lib/core/sync/room.ts';
import { setSpectators } from '../src/lib/core/sync/room-spectators.ts';
import type { LiveGame } from '../src/lib/core/sync/live-games.ts';
import { deskMessage } from '../src/lib/core/sync/storyteller-chat.ts';
import { STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { LedgerGame } from '../src/lib/core/sync/game-ledger.ts';
import { loadRoomState, newStoredRoom } from '../src/lib/core/sync/room-state.ts';
import { dropAvatarPicture } from './room-image-store.ts';
import { roomFile, roomScriptFile } from './room-files.ts';
import { offeredMessage } from './room-pack-store.ts';
import { linkGame, previewResponse } from './room-preview.ts';
import { liveGameIndex, type LiveGameIndex } from './live-games.ts';
import {
	finishOnLeaving,
	noteGameOver,
	notePublished,
	noteRoomOpened,
	sendFinished,
	type RoomLedgerEnv
} from './room-ledger.ts';
import { setRoomPushAddress, type PushEnv } from './push.ts';
import { callTown, callTownSound, playTownSound } from './room-town.ts';
import { hostTownMessage, tellTowns, townMessage, welcomeTown } from './room-towns.ts';
import {
	roomFriends,
	roomFriendsView,
	type RoomFriends,
	type RoomFriendsChange,
	type RoomFriendsView
} from './room-friends.ts';
import {
	closeAll,
	closeSocket,
	memberSockets,
	presentMembers,
	tellAdminWatching,
	refuse,
	refuseNoRoom,
	refuseRemoved,
	send,
	sendText,
	sendToRoles,
	type Attachment
} from './room-sockets.ts';
import {
	accountTags,
	linkAccount,
	restartStorytellers,
	keepFeedback,
	notePresence,
	requestAccount,
	roomPlayers,
	seatAccount,
	type SeatTarget
} from './room-accounts.ts';
import type { FriendBook } from './friends/book.ts';
import type { AccountEnv } from './account/objects.ts';
import { tellDiscord, type DiscordEnv } from './discord/group-posts.ts';
import { recordGame } from './friends/routes.ts';
import type { DataBinding } from './shared-data.ts';
import {
	claimGone,
	claimMessage,
	hostTransfer,
	keepsTransferGame,
	type TransferRoom
} from './room-transfer.ts';
import { isLobbyMessage, lobbyMessage } from './room-lobby.ts';
import { dropReveal, revealMessage } from './room-reveal.ts';
import { dropNightGrimoires, giveNightInfo } from './room-night-grimoire.ts';
import * as voice from './room-voice.ts';
import type { TakenDown } from './room-record.ts';
import { noteOrigin, type TranscribeRoomEnv } from './room-transcribe.ts';
import { followPro } from './room-pro.ts';
import { proChanged } from './room-pro-changed.ts';
import * as listing from './room-listing.ts';
import {
	followListing,
	isWaitingHostMessage,
	holdsHostKey,
	tellWaiting,
	waitingHostMessage,
	waitingMessage,
	waitingSocketGone,
	waitAtDoor
} from './room-waiting.ts';
import { welcomePlayers } from './room-welcome.ts';
import { actOnRoom, reportedRoom, roomLiveGame, type RoomAct } from './room-admin.ts';
import { DeviceSockets } from './device-sockets.ts';
import { MessageLimit } from './message-limit.ts';
import { cryptoRandom } from './random.ts';

export interface RoomEnv extends PushEnv, RoomLedgerEnv, AccountEnv, TranscribeRoomEnv, DiscordEnv {
	ROOMS: DurableObjectNamespace<Room>;
	ROOM_JOINS: RateLimit;
	ROOM_CREATES: RateLimit;
	/** The open rooms' codes, for the admins' Live games (plan J31). */
	LIVE_GAMES: DurableObjectNamespace<LiveGameIndex>;
	/** Friend books, where a finished game's players remember each other (plan F3). */
	FRIEND_BOOKS: DurableObjectNamespace<FriendBook>;
	DATA?: DataBinding;
}

/**
 * A room is deleted after this long with no connections or messages. Durable Object storage
 * otherwise persists until deleted; the object itself hibernates after ~10 s idle and costs
 * nothing then (developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/).
 */
const ROOM_IDLE_MS = 24 * 60 * 60 * 1000;
const KEY_PATTERN = /^[0-9a-f]{32,128}$/;

/**
 * One live room (07-accounts-and-multi-device.md §4.2). The rules live in
 * `core/sync/room.ts`; this object stores the state, checks who is talking, and sends
 * each device its own view: the Storyteller sees members, a player sees the
 * public table and their own place in it.
 */
export class Room extends DurableObject<RoomEnv> {
	/** When the last Back to town call went out; forgotten if the room sleeps, which is fine. */
	private lastCallTown: number | undefined;
	/** What this file's split-off modules act on. */
	private readonly parts = { ctx: this.ctx, env: this.env };
	private readonly messageLimit = new MessageLimit();
	private readonly sockets = new DeviceSockets(this.ctx);

	private async load(): Promise<RoomState | undefined> {
		const room = await this.ctx.storage.get<RoomState>('room');
		return loadRoomState(room);
	}

	/** Pushes the expiry back; called on every connection and message. */
	private async touch(): Promise<void> {
		await this.ctx.storage.setAlarm(Date.now() + ROOM_IDLE_MS);
	}

	async alarm(): Promise<void> {
		closeAll(this.ctx, 'Room expired');
		// Its game stopped being played when the room last heard from anyone.
		await this.forget('expired', Date.now() - ROOM_IDLE_MS);
	}

	/** Deletes the room and takes it off the admins' list, ending its game and any recording. */
	private async forget(finish: 'closed' | 'expired', ended: number): Promise<void> {
		const code = await this.ctx.storage.get<string>('code');
		await voice.recordGone(this.ctx, this.env);
		const last = await finishOnLeaving(
			this.ctx.storage,
			this.env,
			code,
			await this.load(),
			finish,
			ended
		);
		const { groups } = await roomFriendsView(this.ctx);
		await this.ctx.storage.deleteAll();
		if (code) await liveGameIndex(this.env).remove(code);
		if (last) await sendFinished(this.env, last);
		await tellDiscord(this.env, groups);
	}

	/**
	 * Claims a fresh room for a Storyteller; false if the code is already in use. The room keeps
	 * its own code for the admins' list (rooms opened before it was kept are not listed).
	 */
	async open(hostKeyHash: string, code?: string, country?: string): Promise<boolean> {
		if (await this.load()) return false;
		await this.ctx.storage.put('room', newStoredRoom(hostKeyHash));
		if (country) await this.ctx.storage.put(listing.COUNTRY_KEY, country);
		if (code) {
			await this.ctx.storage.put('code', code);
			await liveGameIndex(this.env).add(code);
			this.ctx.waitUntil(noteRoomOpened(this.env, code, Date.now()));
		}
		await this.touch();
		return true;
	}

	/** The game its link's preview names (link-preview.ts); undefined with no room open. */
	async linkGame() {
		return linkGame(this.ctx.storage, await this.load());
	}

	/** An account deleted, or a recording an admin took down: this room records no more of it. */
	async recordTakenDown(what: TakenDown): Promise<void> {
		const room = await this.load();
		if (room) await voice.recordTakenDown(this.parts, room, what);
	}

	/** What Public games shows of this room (also its ping); undefined unless listed. */
	async publicGame(code: string) {
		const room = await this.load();
		return room && listing.roomPublicGame(this.ctx.storage, this.env, code, room);
	}

	/**
	 * What the admins' list shows of this room (plan J31), opened at `opened` as their list
	 * noted it; undefined once it is gone.
	 */
	async liveGame(code: string, opened?: number): Promise<LiveGame | undefined> {
		return roomLiveGame(this.ctx, await this.load(), code, ROOM_IDLE_MS, opened);
	}

	/** A finished game to the admins' history, after this message is answered. */
	private sendToHistory(game: LedgerGame | undefined): void {
		if (game) this.ctx.waitUntil(sendFinished(this.env, game));
	}

	/** The account in a seat or the Storyteller's, for `requester` to friend (room-accounts.ts). */
	async friendSeat(requester: string, target: SeatTarget): Promise<string | 'self' | undefined> {
		return seatAccount(this.ctx, await this.load(), requester, target);
	}

	/** The room's name on Public games, and the account a report of it is about (report-about.ts). */
	async reported(requester?: string, person?: string) {
		return reportedRoom(this.ctx, await this.load(), requester, person);
	}

	/** What an admin does to the room; false when it has nothing to do it to. */
	async byAdmin(act: RoomAct) {
		return actOnRoom(this.parts, await this.load(), act, () => this.close());
	}

	/** The room as its Storyteller's friends tools see it (plan F4-F6, room-friends.ts). */
	async friendsRoom(
		requester: string,
		change?: RoomFriendsChange
	): Promise<RoomFriends | undefined> {
		return (await this.load()) ? roomFriends(this.ctx, requester, change) : undefined;
	}

	/** What friends and groups may see of this room while it is open (plan F5, F6). */
	async friendsView(): Promise<RoomFriendsView | undefined> {
		return (await this.load()) ? roomFriendsView(this.ctx) : undefined;
	}

	private callMoved = () =>
		this.ctx.waitUntil(this.load().then((room) => room && voice.callMoved(this.parts, room)));

	async fetch(request: Request): Promise<Response> {
		const room = await this.load();
		const program = room && (await programConnects(this.ctx, request, this.callMoved));
		if (program) return program;
		const file = roomFile(this.ctx.storage, request, room, () => this.touch());
		if (file) return file;
		if (request.headers.get('Upgrade') !== 'websocket')
			return previewResponse(this.ctx.storage, request, room);
		// Only the admins' route (worker/live-games.ts) reaches a room on this path, after
		// checking the account. An admin's watching doesn't keep the room alive.
		const admin = new URL(request.url).pathname.startsWith('/api/admin/');
		if (!admin) await Promise.all([room && this.touch(), noteOrigin(this.ctx, request.url)]);
		const pair = new WebSocketPair();
		const [client, server] = Object.values(pair);
		this.ctx.acceptWebSocket(server, admin ? [] : accountTags(requestAccount(request)));
		if (admin) server.serializeAttachment({ role: 'admin' } satisfies Attachment);
		return new Response(null, { status: 101, webSocket: client });
	}

	async listeners(speaker: string): Promise<string[]> {
		return voice.recordedListeners(this.ctx, await this.load(), speaker);
	}

	async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		if (isProgram(ws)) return programMessage(this.ctx, String(raw), this.callMoved);
		if (!this.messageLimit.allows(ws, Date.now()))
			return closeSocket(ws, 4429, 'Too many messages');
		return this.sockets.take(ws, () => this.receive(ws, raw));
	}

	private async receive(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		const who = ws.deserializeAttachment() as Attachment | null;
		const limit = who?.role === 'host' ? MAX_GRIMOIRE_BYTES : MAX_SCRIPT_BYTES;
		if (typeof raw !== 'string' || raw.length > limit) return;
		const message = parseClientMessage(raw);
		if (!message || !messageFits(raw.length, message.type, who?.role === 'host')) return;
		let room = await this.load();
		if (!room) return refuseNoRoom(ws);
		if (who?.role === 'admin') {
			if (message.type !== 'hello') return;
			if (!supportsProtocol(message.protocol)) return refuse(ws, 'too-old', 4426, 'Update the app');
			// What the room holds now; later changes follow as they come (save, script, grimoire).
			const script = await this.ctx.storage.get<ScriptView>('script');
			if (script) send(ws, script);
			send(ws, townView(room));
			// The Storyteller's device sends the whole grimoire from now on, if it isn't already.
			tellAdminWatching(this.ctx);
			return;
		}
		await this.touch();

		if (message.type === 'hello') {
			if (typeof message.key !== 'string' || !KEY_PATTERN.test(message.key)) return;
			if (!supportsProtocol(message.protocol)) return refuse(ws, 'too-old', 4426, 'Update the app');
			const hash = await sha256(message.key);
			if (message.role === 'host') {
				if (hash !== room.hostKeyHash) return refuse(ws, 'not-host', 4403, 'Not the Storyteller');
				ws.serializeAttachment({ role: 'host' } satisfies Attachment);
				await linkAccount(this.ctx, ws, { host: true });
				this.ctx.waitUntil(notePresence(this.ctx, this.env, ws, true).catch(() => {}));
				// Phones built before the Storyteller's app hear of it, and look for the update.
				// Its app says whether it shows players' messages; phones offer to send one only then.
				const built = setInbox(setStorytellerBuild(room, message.builtAt), message.inbox);
				if (built !== room) await this.save((room = built));
				else this.followPro();
				send(ws, hostView(room, presentMembers(this.ctx)));
				this.ctx.waitUntil(tellWaiting(this.parts, room));
				send(ws, { type: 'watchers', count: this.watchers(room) });
				await tellTowns(this.ctx, { to: ws });
				tellAdminWatching(this.ctx, { to: ws });
				await listing.sendListing(this.ctx.storage, ws);
				return;
			}
			if (message.role === 'claim') {
				// A device taking the room over (room-transfer.ts): nothing until its code is right.
				const own = typeof message.member === 'string' && (await sha256(message.member));
				ws.serializeAttachment({
					role: 'claim',
					keyHash: hash,
					...(own ? { memberId: own.slice(0, 24) } : {})
				} satisfies Attachment);
				return;
			}
			if (message.role === 'town') return welcomeTown(this.ctx, ws, room, hash, message);
			const memberId = hash.slice(0, 24);
			// Removed by the Storyteller for this game (plan J37): turned away until let back in.
			if (isRemoved(room, memberId)) return refuseRemoved(ws);
			if (await listing.refusesNewcomer(this.parts, ws, room, memberId, message.rules)) return;
			const runsRoom = await holdsHostKey(room, message.host);
			// Others may have joined while that asked this phone's account: read again, so they stay.
			room = await this.load();
			if (!room) return refuseNoRoom(ws);
			if (!runsRoom && mustWait(room, memberId))
				return waitAtDoor(this.transferRoom(), ws, room, memberId, message);
			const joined = join(room, memberId, presentMembers(this.ctx));
			if (!joined) return refuse(ws, 'room-full', 4429, 'Room full');
			// A phone built after the Storyteller's app tells it there is an update to look for.
			const known = runsRoom ? setWaitingHost(joined, memberId) : joined;
			const here = setNewestBuild(known, message.builtAt);
			return welcomePlayers(this.transferRoom(), here, [{ ws, memberId }]);
		}
		if (who?.role === 'claim') {
			await claimMessage(this.transferRoom(), ws, who, message, room);
			return;
		}
		if (who?.role === 'town') return townMessage(this.ctx, ws, who.townId, message);
		if (!who) return;
		if (who.role === 'waiting')
			return waitingMessage(this.transferRoom(), ws, who, message, raw, room);
		if (who.role === 'host' && isWaitingHostMessage(message))
			return waitingHostMessage(this.transferRoom(), ws, message, room);
		if (message.type.startsWith('voice-'))
			return voice.voiceMessage(this.parts, ws, who, JSON.parse(raw), room);
		if (message.type === 'listing' && who.role === 'host') {
			const listed = await listing.listingMessage(this.parts, ws, message.listing);
			const now = listed === undefined ? undefined : await this.load();
			return now && followListing(this.transferRoom(), now, listed!);
		}

		if (isLobbyMessage(message)) return lobbyMessage(this.transferRoom(), ws, who, message, room);

		// Votes on nominations, and the Storyteller chat (storyteller-chat.ts).
		const by = who.role === 'host' ? STORYTELLER : who.role === 'player' ? who.memberId : '';
		const voted = by && nominationVoteMessage(room, by, message);
		const given = !voted && by && nightInfoMessage(room, by, message);
		if (given) {
			if (given === room) return;
			await this.save(given);
			return giveNightInfo(this.ctx, given, message);
		}
		const desk = voted || (by && deskMessage(room, by, message, Date.now(), crypto.randomUUID()));
		if (desk) return desk === room ? undefined : this.save(desk);

		if (who.role === 'player') {
			const id = who.memberId;
			if (message.type === 'request') {
				room = setName(room, id, message);
			} else if (message.type === 'leave') {
				// Gone from the room, not turned into a spectator (Trevor, 2026-11-16).
				for (const socket of memberSockets(this.ctx, id)) closeSocket(socket, 1000, 'Left');
				room = leaveRoom(room, id);
			} else if (message.type === 'look') {
				const avatars = await this.ctx.storage.get<Record<string, string>>('avatars');
				const next = setLook(room, id, message, avatars?.[id]);
				if (next === room) return;
				room = next;
			} else if (message.type === 'report-picture') {
				const next = reportPicture(room, id, message.seatId, Date.now());
				if (next === room) return;
				room = next;
			} else if (message.type === 'message') {
				if (await listing.writesSuspended(this.parts, ws))
					return send(ws, { type: 'message-delivered', delivered: false });
				const next = sendMessage(
					room,
					id,
					message.text,
					Date.now(),
					crypto.randomUUID(),
					message.consult,
					message.replyTo
				);
				// The phone hears only whether it arrived, never what it said (Trevor, 2026-10-28:
				// "no message log", but "a confirmation message that a message has been sent").
				if (next === room) return send(ws, { type: 'message-delivered', delivered: false });
				await this.save(next);
				send(ws, { type: 'message-delivered', delivered: true });
				return;
			} else if (message.type === 'vote') {
				room = castVote(room, id, message.voteId, message.choice);
			} else if (message.type === 'feedback') {
				room = receiveFeedback(room, id, message.gameId, message.feedback, crypto.randomUUID());
				this.ctx.waitUntil(keepFeedback(this.ctx, this.env, room, Date.now()));
			} else if (message.type === 'script-ballot') {
				room = castScriptBallot(room, id, message.voteId, message.choices, Date.now());
			} else if (message.type === 'role-seen') {
				const next = roleSeen(room, id);
				if (next === room) return;
				room = next;
			} else if (message.type === 'count') {
				const next = takeCount(room, id, message.number, message.free);
				if (next === room) return;
				room = next;
			} else if (message.type === 'hold-traveller' || message.type === 'confirm-traveller') {
				const next = travellerPickMessage(room, message, id);
				// A refused tap: the hold that beat it was already sent to every phone.
				if (next === room) return;
				room = next;
			} else if (
				message.type === 'sit' ||
				message.type === 'claim-seat' ||
				message.type === 'leave-seat'
			) {
				// Passed on to the Storyteller's device, which seats them on the board (plan J38).
				const wish = sitWish(room, id, message);
				if (wish) sendToRoles(this.ctx, ['host'], wish);
				return;
			} else if (message.type === 'party-act') {
				const next = partyAct(room, { memberId: id }, message.action, cryptoRandom, Date.now());
				if (next === room) return;
				room = next;
			} else if (message.type === 'push') {
				return setRoomPushAddress(this.ctx.storage, id, message.address);
			} else if (message.type === 'showing') {
				// Read afresh: `voice` may have been set since `who` was read.
				const now = ws.deserializeAttachment() as Extract<Attachment, { role: 'player' }>;
				ws.serializeAttachment({ ...now, showing: message.on === true } satisfies Attachment);
				return;
			} else return;
			await this.save(room);
			return;
		}

		if (await hostTownMessage(this.ctx, message)) return;
		switch (message.type) {
			case 'publish':
				if (typeof message.gameId !== 'string' || !Array.isArray(message.state?.seats)) return;
				if (room.gameId !== message.gameId) await restartStorytellers(this.ctx);
				room = publishTable(room, message, presentMembers(this.ctx));
				await dropReveal(this.ctx, room);
				await dropNightGrimoires(this.ctx, room);
				this.sendToHistory(
					await notePublished(
						this.ctx.storage,
						this.env,
						await this.ctx.storage.get<string>('code'),
						room,
						presentMembers(this.ctx).size,
						Date.now()
					)
				);
				break;
			case 'reveal':
			case 'unreveal':
				return revealMessage(this.ctx, room, message);
			case 'script': {
				// Kept apart from the room, so the table's frequent changes don't resend it.
				if (!isScript(message.script)) return;
				const view: ScriptView = {
					type: 'script',
					script: message.script,
					file: await roomScriptFile(message.script)
				};
				await this.ctx.storage.put('script', view);
				sendToRoles(this.ctx, ['player', 'town', 'admin'], view);
				return;
			}
			case 'grim-viewers': {
				const next = setGrimViewers(room, message.members);
				// Nobody left with Grim view: the grimoire kept for them goes.
				if (!next.grimViewers) await this.ctx.storage.delete('grimoire');
				room = next;
				break;
			}
			case 'grimoire': {
				if (!isSharedGrimoire(message.grimoire)) return;
				const view: GrimoireView = { type: 'grimoire', grimoire: message.grimoire };
				// A transfer that brings the game keeps the latest for the device taking over.
				await keepsTransferGame(this.ctx, room, view);
				// An admin's copy is passed on and never stored.
				sendToRoles(this.ctx, ['admin'], view);
				return;
			}
			case 'grim-view': {
				const viewers = grimViewersOf(room);
				if (!isSharedGrimoire(message.grimoire) || !viewers.length) return;
				const view: GrimoireView = { type: 'grimoire', grimoire: message.grimoire };
				// Kept for a phone with Grim view that joins later.
				await this.ctx.storage.put('grimoire', view);
				const text = JSON.stringify(view);
				for (const socket of this.ctx.getWebSockets()) {
					const to = socket.deserializeAttachment() as Attachment | null;
					if (to?.role === 'player' && viewers.includes(to.memberId)) sendText(socket, text);
				}
				return;
			}
			case 'open-transfer':
			case 'close-transfer':
			case 'answer-transfer':
			case 'offer-transfer':
				return hostTransfer(this.transferRoom(), ws, room, message);
			case 'unseat':
				room = unseat(room, message.memberId);
				break;
			case 'remove': {
				room = removeMember(room, message.memberId);
				for (const socket of memberSockets(this.ctx, message.memberId)) refuseRemoved(socket);
				break;
			}
			case 'let-back-in':
				room = letBackIn(room, message.memberId);
				break;
			case 'seating':
				room = setSeatingOpen(room, message.open);
				break;
			case 'spectator-messages':
				room = setSpectatorMessages(room, message.allow);
				break;
			case 'spectators':
				room = setSpectators(room, message.allow);
				break;
			case 'art':
			case 'sound-packs':
			case 'needs':
				room = await offeredMessage(this.ctx.storage, room, message);
				break;
			case 'count-off':
			case 'end-count-off':
			case 'name-count':
				room = countOffMessage(room, message);
				break;
			case 'open-traveller-pick':
			case 'close-traveller-pick':
			case 'traveller-for':
				room = travellerPickMessage(room, message);
				break;
			case 'judge-picture': {
				const next = judgePicture(room, message.hash, message.allow);
				if (next === room) return;
				// A picture taken away is deleted, so no grim can load it again.
				const owner = room.members.find((m) => m.picture === message.hash && !message.allow);
				room = next;
				if (owner) await dropAvatarPicture(this.ctx.storage, message.hash, owner.memberId);
				break;
			}
			case 'seat':
				room = seat(room, message.memberId, message.seatId);
				break;
			case 'open-vote':
				room = openVote(room, message.voteId, message.options, message.ability);
				break;
			case 'close-vote':
				room = closeVote(room);
				break;
			case 'game-over': {
				const wasOver = room.ended?.gameId === message.gameId;
				room = gameOver(room, message.gameId, message.winner, message.reason, message.result);
				await dropNightGrimoires(this.ctx, room);
				const code = await this.ctx.storage.get<string>('code');
				this.sendToHistory(await noteGameOver(this.ctx.storage, this.env, code, room, Date.now()));
				// Its signed-in players remember each other (plan F3), once per game.
				if (!wasOver && room.ended && room.gameId) {
					const game = room.gameId;
					const players = await roomPlayers(this.ctx, room);
					this.ctx.waitUntil(recordGame(this.env, game, players));
				}
				break;
			}
			case 'reopen-game':
				room = reopenGame(room, message.gameId);
				await dropReveal(this.ctx, room);
				break;
			case 'choosing':
				room = setChoosing(room, message.on);
				break;
			case 'open-script-vote':
				room = openScriptVote(
					room,
					message.voteId,
					message.kind,
					message.options,
					message.minutes,
					Date.now(),
					message.subject,
					message.showTally
				);
				break;
			case 'script-vote-tally':
				room = showScriptVoteTally(room, message.show);
				break;
			case 'end-script-vote':
				room = endScriptVote(room, Date.now());
				break;
			case 'close-script-vote':
				room = closeScriptVote(room);
				break;
			case 'roles':
				room = setRoles(room, message);
				break;
			case 'call-town': {
				// Not kept: only phones here now hear it (plan U2).
				const now = Date.now();
				if (!canCallTown(this.lastCallTown, now)) return;
				this.lastCallTown = now;
				callTown(this.ctx, this.env, callTownSound(message.sound));
				return;
			}
			case 'town-sound':
				playTownSound(this.ctx, message);
				return;
			case 'party':
			case 'party-start':
			case 'party-act':
			case 'party-close':
				room = partyHostMessage(room, message, () => crypto.randomUUID(), cryptoRandom, Date.now());
				break;
			case 'close':
				return this.close();
			default:
				return;
		}
		await this.save(room);
	}

	/**
	 * A phone leaving changes who is here now, which the other phones show as their seats'
	 * candles, and the Storyteller's count of who is watching on Grim view.
	 */
	async webSocketClose(ws: WebSocket): Promise<void> {
		const who = ws.deserializeAttachment() as Attachment | null;
		if (isProgram(ws)) return programGone(this.ctx, ws, this.callMoved);
		if (who?.role === 'host' || who?.role === 'player') {
			this.followPro(ws);
			this.ctx.waitUntil(notePresence(this.ctx, this.env, ws, false).catch(() => {}));
		}
		if (who?.role === 'admin') tellAdminWatching(this.ctx, { going: ws });
		if (who?.role === 'town') this.ctx.waitUntil(tellTowns(this.ctx, { going: ws }));
		const env = this.parts;
		this.ctx.waitUntil(this.load().then((room) => voice.voiceSocketGone(env, ws, room)));
		if (who?.role === 'waiting' || who?.role === 'host') {
			const room = await this.load();
			if (room) waitingSocketGone(this.parts, ws, room);
		}
		if (who?.role === 'player' || who?.role === 'claim') {
			const room = await this.load();
			if (room && who.role === 'claim') await claimGone(this.transferRoom(), room, who.keyHash);
			else if (room) {
				this.tellHost(room, ws);
				this.tellPlayers(room, ws);
				this.tellWatchers(room, ws);
				this.ctx.waitUntil(tellWaiting(this.parts, room, ws));
			}
		}
	}

	/** Sends the Storyteller's device its view, without storing anything. */
	private tellHost(room: RoomState, going?: WebSocket): void {
		sendToRoles(this.ctx, ['host'], hostView(room, presentMembers(this.ctx, going)));
	}

	/** Sends each phone its view again, without storing anything: who is here has changed. */
	private tellPlayers(room: RoomState, going: WebSocket): void {
		const present = presentMembers(this.ctx, going);
		for (const socket of this.ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (who?.role === 'player' && socket !== going)
				sendText(socket, JSON.stringify(playerView(room, who.memberId, present)));
		}
	}

	/** Phones with Grim view connected now, leaving out one that is going. */
	private watchers(room: RoomState, going?: WebSocket): number {
		const viewers = grimViewersOf(room);
		return [...presentMembers(this.ctx, going)].filter((id) => viewers.includes(id)).length;
	}

	/** Sends the Storyteller's device how many are watching. */
	private tellWatchers(room: RoomState, going?: WebSocket): void {
		const count = this.watchers(room, going);
		sendToRoles(this.ctx, ['host'], { type: 'watchers', count });
	}

	/** What a transfer needs from this room (room-transfer.ts). */
	private transferRoom(): TransferRoom & voice.VoiceHost {
		return {
			ctx: this.ctx,
			env: this.env,
			load: () => this.load(),
			save: (room) => this.save(room)
		};
	}

	/** The game's Pro follows who is playing (room-pro.ts), in the background. */
	private followPro(going?: WebSocket): void {
		const changed = (on: boolean, room: RoomState) => proChanged(this.parts, room, on);
		this.ctx.waitUntil(followPro(this.parts, () => this.load(), changed, { going }));
	}

	/** Stores the room and sends every device its updated view. */
	private async save(room: RoomState): Promise<void> {
		await this.ctx.storage.put('room', room);
		this.tellWatchers(room);
		voice.followVoiceRoster(this.parts, room);
		this.followPro();
		const present = presentMembers(this.ctx);
		const host = JSON.stringify(hostView(room, present));
		const town = JSON.stringify(townView(room));
		for (const socket of this.ctx.getWebSockets()) {
			const who = socket.deserializeAttachment() as Attachment | null;
			if (!who || who.role === 'claim' || who.role === 'waiting') continue;
			sendText(
				socket,
				who.role === 'host'
					? host
					: who.role === 'town' || who.role === 'admin'
						? town
						: JSON.stringify(playerView(room, who.memberId, present))
			);
		}
		// After the views: the Storyteller's device acts on what it hears first.
		this.ctx.waitUntil(tellWaiting(this.parts, room));
	}

	private async close(): Promise<void> {
		closeAll(this.ctx, 'Room closed');
		await this.forget('closed', Date.now());
	}
}
