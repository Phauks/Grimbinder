import { DurableObject } from 'cloudflare:workers';
import {
	nominationVoteMessage,
	nightInfoMessage,
	secretChoiceMessage,
	MAX_HOST_MESSAGE_BYTES,
	MAX_SCRIPT_BYTES,
	MAX_WHOLE_GAME_BYTES,
	messageFits,
	parseClientMessage,
	type ClientMessage,
	type RoomState
} from '../src/lib/core/sync/room.ts';
import {
	inEachTown,
	inTown,
	isGameTownsMessage,
	isTown
} from '../src/lib/core/sync/room-game-towns.ts';
import type { LedgerGame } from '../src/lib/core/sync/game-ledger.ts';
import type { MoveClaim } from '../src/lib/core/sync/room-move.ts';
import type { LiveGame } from '../src/lib/core/sync/live-games.ts';
import { deskMessage } from '../src/lib/core/sync/storyteller-chat.ts';
import { stoppedInMessage } from '../src/lib/core/sync/room-words.ts';
import { STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import { loadRoomState, newStoredRoom } from '../src/lib/core/sync/room-state.ts';
import { settleFollowing } from '../src/lib/core/sync/room-follow.ts';
import { storytellerLeft } from '../src/lib/core/sync/room-stand-in.ts';
import { roomIdleMs } from '../src/lib/core/sync/slow-game.ts';
import { isUnfinished } from '../src/lib/core/sync/unfinished-game.ts';
import { roomFile } from './room-files.ts';
import { linkGame, previewResponse } from './room-preview.ts';
import { liveGameIndex } from './live-games.ts';
import { finishOnLeaving, noteRoomOpened, sendFinished } from './room-ledger.ts';
import { tellTowns, townMessage } from './room-towns.ts';
import {
	roomFriends,
	roomFriendsView,
	type RoomFriends,
	type RoomFriendsChange,
	type RoomFriendsView
} from './room-friends.ts';
import { pictureState } from './pictures/state.ts';
import {
	closeAdmin,
	closeAll,
	closeSocket,
	hostConnected,
	send,
	tellAdminWatching,
	refuseNoRoom,
	type Attachment
} from './room-sockets.ts';
import {
	accountsAtTable,
	notePresence,
	peopleHere,
	seatAccount,
	socketAccount,
	speakerAccounts,
	type SeatTarget
} from './room-accounts.ts';
import { tellDiscord } from './discord/group-posts.ts';
import { claimGone, claimMessage, dropOldCopy } from './room-transfer.ts';
import { aboutMove, claimMove, offerMove, takeBox, type Moved } from './room-move.ts';
import { isLobbyMessage, lobbyMessage } from './room-lobby.ts';
import { giveNightInfo } from './room-night-grimoire.ts';
import { callHostGone, callHostSays } from './call-host.ts';
import { callHostConnects, offerCallComputer } from './call-computers.ts';
import * as voice from './room-voice.ts';
import * as stream from './room-stream-messages.ts';
import { streamGone } from './stream-notes.ts';
import { streamForReport, type ReportedStream } from './stream-report.ts';
import type { TakenDown } from './room-record.ts';
import { noteOrigin } from './room-transcribe.ts';
import { followMarks } from './room-marks.ts';
import { followPro } from './room-pro.ts';
import { proChanged } from './room-pro-changed.ts';
import * as listing from './room-listing.ts';
import {
	followListing,
	isWaitingHostMessage,
	tellWaiting,
	waitingHostMessage,
	waitingMessage,
	waitingSocketGone
} from './room-waiting.ts';
import { actOnRoom, adminHello, reportedRoom, roomLiveGame, type RoomAct } from './room-admin.ts';
import { tellRoom } from './room-maintenance.ts';
import type { Maintenance } from '../src/lib/core/maintenance/maintenance.ts';
import { DeviceSockets } from './device-sockets.ts';
import type { RoomEnv } from './room-env.ts';
import { nextRoomMoment, notExpired, setRoomAlarm } from './room-alarm.ts';
import { backIn, noteLeft } from './room-away.ts';
import { KEEPS_GAME, rest, restedEnough, resting, wakeFor } from './room-rest.ts';
import { passSlowMoment, slowMessage } from '../src/lib/core/sync/slow-room.ts';
import { keepsPrivateChat } from '../src/lib/core/sync/slow-chat.ts';
import { signMessage, withoutMessages } from '../src/lib/core/sync/room-messages.ts';
import { settleChat } from './room-kept-chat.ts';
import {
	forgetWrittenHere,
	noteWriter,
	writtenHere,
	type WrittenMessage
} from './room-chat-accounts.ts';
import { hello } from './room-hello.ts';
import { tellSlowNews } from './room-slow-news.ts';
import { talkByText } from './room-slow-talk.ts';
import {
	followMembers,
	gameTownsMessage,
	liveTown,
	liveTowns,
	messageTown,
	seatedAway
} from './room-game-towns.ts';
import type { LiveRoom } from './room-live.ts';
import { playerSays } from './room-player.ts';
import { storytellerSays } from './room-storyteller.ts';
import {
	followShared,
	isStorytellersMessage,
	storytellersMessage,
	tellStorytellers
} from './room-storytellers.ts';
import { isTableMessage, RoomTable } from './room-table.ts';
import { tellHost, tellPlayers, tellViewsOf, tellWatchers } from './room-views.ts';

/** The most any message may hold; `messageFits` says how much each kind may. */
const LARGEST = Math.max(MAX_SCRIPT_BYTES, MAX_WHOLE_GAME_BYTES);

/**
 * One live room (07-accounts-and-multi-device.md §4.2). The rules live in
 * `core/sync/room.ts`; this object stores the state, checks who is talking, and sends
 * each device its own view: the Storyteller sees members, a player sees the
 * public table and their own place in it.
 */
export class Room extends DurableObject<RoomEnv> {
	/** What the modules that act on a device's message work with. */
	private readonly parts: LiveRoom = {
		ctx: this.ctx,
		env: this.env,
		load: () => this.load(),
		save: (room) => this.save(room),
		close: () => this.close(),
		followPro: () => this.followPro(),
		chatOff: () => this.chatOff()
	};
	private readonly sockets = new DeviceSockets(this.ctx, this.env);
	/** The open table its people move pieces on. */
	private readonly table = new RoomTable(this.ctx);
	/** How long the expiry last gave the room; undefined since the object woke, or the room rests. */
	private keptMs: number | undefined;
	/** The game's next moment the alarm is set for, as `keptMs`. */
	private nextAt: number | undefined;

	/** That a room can wake and read what it keeps, for the status page's checks (health.ts). */
	async answers(): Promise<boolean> {
		await this.ctx.storage.get('room');
		return true;
	}

	private async load(): Promise<RoomState | undefined> {
		const room = await this.ctx.storage.get<RoomState>('room');
		return loadRoomState(room);
	}

	/**
	 * Pushes the expiry back; called on every connection and message. A room is deleted once
	 * nobody has used it for `roomIdleMs`, or rests if its game isn't finished (room-rest.ts):
	 * Durable Object storage otherwise persists until deleted.
	 * The object itself hibernates after ~10 s idle and costs nothing then
	 * (developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/).
	 */
	private async touch(room: RoomState): Promise<void> {
		this.keptMs = roomIdleMs(room);
		this.nextAt = nextRoomMoment(room);
		await setRoomAlarm(this.ctx.storage, room, Date.now() + this.keptMs);
	}

	async alarm(): Promise<void> {
		const room = await this.load();
		const expires = room && (await notExpired(this.ctx.storage));
		if (room && expires) {
			const next = inEachTown(room, (seen) => passSlowMoment(seen, Date.now()));
			// Nobody used the room, so its expiry stays: `save` sees nothing to push back.
			this.keptMs = roomIdleMs(next);
			this.nextAt = nextRoomMoment(next);
			// With nothing to store, the time alone changed what its devices see (room-stand-in.ts).
			if (next !== room) await this.save(next);
			else for (const at of liveTowns(this.ctx, next)) tellViewsOf(at.ctx, at.room);
			settleChat(this.parts, next);
			return setRoomAlarm(this.ctx.storage, next, expires);
		}
		const kept = await resting(this.ctx.storage);
		if (kept && !restedEnough(kept)) return rest(this.ctx, kept.room, kept.usedAt);
		// Its game stopped being played when the room last heard from anyone.
		const usedAt = kept?.usedAt ?? Date.now() - (room ? roomIdleMs(room) : 0);
		if (room && (await this.keepsGame(room))) return this.rest(room, usedAt);
		closeAll(this.ctx, 'Room expired');
		await this.forget('expired', usedAt, kept?.room);
	}

	private async keepsGame(room: RoomState): Promise<boolean> {
		if (!(await this.ctx.storage.get(KEEPS_GAME))) return false;
		return isUnfinished(room, await this.table.piecesOut(room));
	}

	/** Keeps the game for whoever comes back to it, and nothing else of the room. */
	private async rest(room: RoomState, usedAt: number): Promise<void> {
		// A device left open all day connects again, to the game alone.
		for (const ws of this.ctx.getWebSockets()) closeSocket(ws, 1012, 'Room resting');
		const { code, groups } = await this.endOutside();
		await this.table.rest(room);
		await rest(this.ctx, room, usedAt);
		this.keptMs = undefined;
		if (code) await liveGameIndex(this.env).remove(code);
		await tellDiscord(this.env, groups);
	}

	/** A device back in its game opens the room again, as its hello says who it is. */
	private async wake(message: ClientMessage): Promise<RoomState | undefined> {
		if (await wakeFor(this.ctx.storage, message)) {
			const code = await this.ctx.storage.get<string>('code');
			if (code) await liveGameIndex(this.env).add(code);
		}
		return this.load();
	}

	/** Ends any recording and stream. Gives the room's code and the groups that show it. */
	private async endOutside(): Promise<{ code?: string; groups: string[] }> {
		await voice.recordGone(this.ctx, this.env);
		await streamGone(this.parts);
		const code = await this.ctx.storage.get<string>('code');
		return { code, groups: (await roomFriendsView(this.ctx)).groups };
	}

	/** Deletes the room and takes it off the admins' list, ending its game and any recording. */
	private async forget(
		finish: 'closed' | 'expired',
		ended: number,
		rested?: RoomState
	): Promise<void> {
		const { code, groups } = await this.endOutside();
		const room = rested ?? (await this.load());
		const last: LedgerGame[] = [];
		for (const at of room ? liveTowns(this.ctx, room) : []) {
			const game = await finishOnLeaving(at.ctx.storage, this.env, code, at.room, finish, ended);
			if (game) last.push(game);
		}
		await this.ctx.storage.deleteAll();
		if (code) await liveGameIndex(this.env).remove(code);
		for (const game of last) await sendFinished(this.env, game);
		await tellDiscord(this.env, groups);
	}

	/**
	 * Claims a fresh room for a Storyteller; false if the code is already in use. The room keeps
	 * its own code for the admins' list (rooms opened before it was kept are not listed).
	 */
	async open(hostKeyHash: string, code?: string, country?: string): Promise<boolean> {
		if ((await this.load()) || (await resting(this.ctx.storage))) return false;
		const room = newStoredRoom(hostKeyHash);
		await this.ctx.storage.put({ room, [KEEPS_GAME]: true });
		if (country) await this.ctx.storage.put(listing.COUNTRY_KEY, country);
		if (code) {
			await this.ctx.storage.put('code', code);
			await liveGameIndex(this.env).add(code);
			this.ctx.waitUntil(noteRoomOpened(this.env, code, Date.now()));
		}
		await this.touch(room);
		return true;
	}

	/** The game its link's preview names (link-preview.ts); undefined with no room open. */
	async linkGame() {
		return linkGame(this.ctx.storage, await this.load());
	}

	/** An account deleted, or a recording an admin took down: this room records and streams no more of it. */
	async recordTakenDown(what: TakenDown): Promise<void> {
		const room = await this.load();
		if (!room) return;
		const cut = 'account' in what ? stream.accountGone(this.parts, room, what.account) : undefined;
		// The recording stops even when the stream's side fails.
		await Promise.resolve(cut).finally(() => voice.recordTakenDown(this.parts, room, what));
	}

	/** What an account wrote in this room's chat, where it is kept (room-chat-accounts.ts). */
	async writtenBy(account: string): Promise<WrittenMessage[]> {
		const room = await this.load();
		return room ? writtenHere(this.ctx, room, account) : [];
	}

	/** That account is deleted, and what it wrote here goes too. */
	async forgetWritten(account: string): Promise<void> {
		const room = await this.load();
		if (room) await forgetWrittenHere(this.parts, room, account);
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
		return roomLiveGame(this.ctx, await this.load(), code, opened);
	}

	/** The stream of this game, for someone's report; with `end`, an admin ends that one. */
	async reportedStream(end?: string): Promise<ReportedStream | undefined> {
		const room = await this.load();
		return room && streamForReport(this.parts, room, end);
	}

	/** The account in a seat or the Storyteller's, for `requester` to friend (room-accounts.ts). */
	async friendSeat(requester: string, target: SeatTarget): Promise<string | 'self' | undefined> {
		return seatAccount(this.ctx, await this.load(), requester, target);
	}

	/** Each speaker's account, for `requester` to block them (friends/room-blocks.ts). */
	async speakerAccounts(requester: string): Promise<Record<string, string> | undefined> {
		return (await this.load()) ? speakerAccounts(this.ctx, requester) : undefined;
	}

	/** The room's name on Public games, and the account a report of it is about (report-about.ts). */
	async reported(requester?: string, person?: string, line?: string) {
		return reportedRoom(this.ctx, await this.load(), requester, person, line);
	}

	/** A picture on its open table and whose room it is, for an admin with the picture's link. */
	async tablePicture(hash: string) {
		const room = await this.load();
		const picture = room && (await this.table.picture(hash));
		return picture && { ...picture, account: (await reportedRoom(this.ctx, room))?.account };
	}

	/** What an admin does to the room; false when it has nothing to do it to. */
	async byAdmin(act: RoomAct) {
		return actOnRoom(this.parts, await this.load(), act, () => this.close());
	}

	/** This account watches it from Live games no longer. */
	async endWatching(account: string): Promise<void> {
		closeAdmin(this.ctx, account);
	}

	/** Maintenance is planned, changed or over (worker/maintenance.ts). */
	async maintenance(now: Maintenance | undefined): Promise<void> {
		tellRoom(this.ctx, now);
	}

	/** The room as its Storyteller's friends tools see it (plan F4-F6, room-friends.ts). */
	async friendsRoom(
		requester: string,
		change?: RoomFriendsChange
	): Promise<RoomFriends | undefined> {
		return (await this.load()) ? roomFriends(this.ctx, requester, change) : undefined;
	}

	/** How many people have this room open, for the voice channel its game started from. */
	async peopleHere(): Promise<number> {
		return (await this.load()) ? peopleHere(this.ctx) : 0;
	}

	/** Who a question about this room's game must never reach (plan M159), for its Storyteller. */
	async rulingRoom(requester: string): Promise<string[] | undefined> {
		return (await this.load()) ? accountsAtTable(this.ctx, requester) : undefined;
	}

	/** What friends and groups may see of this room while it is open (plan F5, F6). */
	async friendsView(): Promise<RoomFriendsView | undefined> {
		return (await this.load()) ? roomFriendsView(this.ctx) : undefined;
	}

	/** The room, for the programs that can carry its call. */
	private readonly calls = voice.callRoom(this.parts);

	/** A key for a program on the computer of whoever `keyHash` is in this room. */
	offerComputer(keyHash: string): Promise<{ key: string } | undefined> {
		return offerCallComputer(this.calls, keyHash);
	}

	/** Someone goes on from their browser in our app, or back (room-move.ts). */
	async move(claim: MoveClaim): Promise<Moved> {
		return claimMove(this.ctx, await this.load(), claim);
	}

	/** The game a link to go on with is for, before anyone says yes to it. */
	async aboutMove(ticket: string) {
		return aboutMove(this.ctx, await this.load(), ticket);
	}

	async moveBox(id: string, box: ArrayBuffer): Promise<boolean> {
		return takeBox(this.ctx, id, box);
	}

	async fetch(request: Request): Promise<Response> {
		const room = await this.load();
		const program = room && (await callHostConnects(this.calls, request));
		if (program) return program;
		const touch = async () => room && this.touch(room);
		const checked = (bytes: ArrayBuffer, hash: string) => pictureState(this.env, bytes, hash);
		const table = await this.table.request(request, room, touch, checked);
		// A game put on the table has its name on the stream.
		if (table && room && request.url.endsWith('/table')) stream.tellPagesNow(this.parts, room);
		if (table) return table;
		const file = roomFile(this.ctx.storage, request, room, touch, checked);
		if (file) return file;
		if (request.headers.get('Upgrade') !== 'websocket')
			return previewResponse(this.ctx.storage, request, room);
		// Only the admins' route (worker/live-games.ts) reaches a room on this path, after
		// checking the account. An admin's watching doesn't keep the room alive.
		const admin = new URL(request.url).pathname.startsWith('/api/admin/');
		if (!admin) await Promise.all([room && this.touch(room), noteOrigin(this.ctx, request.url)]);
		return this.sockets.open(request, admin);
	}

	async listeners(speaker: string): Promise<string[]> {
		return voice.recordedListeners(this.ctx, await this.load(), speaker);
	}

	async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		if (callHostSays(this.calls, ws, raw)) return;
		return this.sockets.take(ws, () => this.receive(ws, raw));
	}

	private async receive(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		const who = ws.deserializeAttachment() as Attachment | null;
		const limit = who?.role === 'host' ? LARGEST : MAX_HOST_MESSAGE_BYTES;
		if (typeof raw !== 'string' || raw.length > limit) return;
		const message = parseClientMessage(raw);
		if (!message) return;
		const about = message.type === 'in-game-town' ? message.message?.type : message.type;
		if (!messageFits(raw.length, about, who?.role === 'host')) return;
		const room = (await this.load()) ?? (await this.wake(message));
		if (!room) return refuseNoRoom(ws);
		const word = stoppedInMessage(message);
		if (word) return send(ws, { type: 'word-stopped', word });
		const live = this.parts;
		if (who?.role === 'admin') return adminHello(this.ctx, ws, message, room);
		await this.touch(room);

		if (message.type === 'hello') {
			const back = await backIn(this.ctx, this.table, room, ws);
			if (back !== room) await this.save(back);
			await hello(live, ws, message, back);
			return this.table.showPage(ws, back);
		}
		if (!who || who.role === 'call-host') return;
		if (message.type === 'move-offer') return offerMove(ws, who, message.ticket);
		if (who.role === 'claim') return void (await claimMessage(live, ws, who, message, room));
		if (who.role === 'town') return townMessage(this.ctx, ws, who.townId, message);
		if (who.role === 'stream') return stream.pageMessage(live, ws, who.page, JSON.parse(raw), room);
		if (who.role === 'waiting') return waitingMessage(live, ws, who, message, raw, room);
		if (message.type.startsWith('stream-'))
			return stream.streamMessage(live, ws, who, JSON.parse(raw), room);
		if (who.role === 'host' && isWaitingHostMessage(message))
			return waitingHostMessage(live, ws, message, room);
		if (message.type.startsWith('voice-'))
			return voice.voiceMessage(live, ws, who, JSON.parse(raw), room);
		if (message.type === 'listing' && who.role === 'host') {
			const listed = await listing.listingMessage(live, ws, message.listing);
			const now = listed === undefined ? undefined : await this.load();
			return now && followListing(live, now, listed!);
		}
		if (isTableMessage(message)) return this.table.receive(ws, who, message, room);
		if (isLobbyMessage(message)) return lobbyMessage(live, ws, who, message, room);
		if (isGameTownsMessage(message))
			return who.role === 'host' ? gameTownsMessage(live, ws, message, room) : undefined;
		if (message.type !== 'in-game-town') {
			const town = messageTown(room, who, message);
			return this.gameMessage(room, town, ws, who, message);
		}
		if (who.role !== 'host' || !isTown(room, message.town)) return;
		const inner = parseClientMessage(JSON.stringify(message.message ?? null));
		if (inner) return this.gameMessage(room, message.town, ws, who, inner);
	}

	/** What a device says of the game: in its `town`, or with none, of the whole room. */
	private async gameMessage(
		whole: RoomState,
		town: number | undefined,
		ws: WebSocket,
		who: Extract<Attachment, { role: 'host' | 'player' }>,
		message: ClientMessage
	): Promise<void> {
		const live = town === undefined ? this.parts : liveTown(this.parts, whole, town);
		const room = town === undefined ? whole : inTown(whole, town);
		// Votes on nominations, and the Storyteller chat (storyteller-chat.ts).
		const by = who.role === 'host' ? STORYTELLER : who.memberId;
		const voted = slowMessage(room, by, message) ?? nominationVoteMessage(room, by, message);
		const given = !voted && nightInfoMessage(room, by, message);
		if (given) {
			if (given === room) return;
			await live.save(given);
			return giveNightInfo(live.ctx, given, message);
		}
		const secret = !voted && secretChoiceMessage(room, by, message);
		if (secret) return secret === room ? undefined : live.save(secret);
		const id = crypto.randomUUID();
		const desk = voted || deskMessage(room, by, message, Date.now(), id);
		if (desk) {
			if (desk === room) return;
			const writer = socketAccount(this.ctx, ws);
			if (writer && keepsPrivateChat(desk))
				this.ctx.waitUntil(noteWriter(this.ctx, this.env, writer));
			return live.save(signMessage(desk, id, writer));
		}

		if (who.role === 'host' && isStorytellersMessage(message))
			return storytellersMessage(live, ws, who, message, room);
		if (who.role === 'player') return playerSays(live, ws, who.memberId, message, room);
		return storytellerSays(live, ws, message, room);
	}

	/**
	 * A phone leaving changes who is here now, which the other phones show as their seats'
	 * candles, and the Storyteller's count of who is watching on Grim view.
	 */
	async webSocketClose(ws: WebSocket): Promise<void> {
		if (callHostGone(this.calls, ws)) return;
		const who = ws.deserializeAttachment() as Attachment | null;
		if (who?.role === 'host' || who?.role === 'player') {
			this.followPro(ws);
			await noteLeft(this.ctx, ws);
			this.ctx.waitUntil(notePresence(this.ctx, this.env, ws, false).catch(() => {}));
		}
		if (who?.role === 'admin') tellAdminWatching(this.ctx, { going: ws });
		if (who?.role === 'town') this.ctx.waitUntil(tellTowns(this.ctx, { going: ws }));
		this.ctx.waitUntil(this.load().then((room) => voice.voiceSocketGone(this.parts, ws, room)));
		if (who?.role === 'waiting' || who?.role === 'host') {
			const room = await this.load();
			if (room) waitingSocketGone(this.parts, ws, room);
			if (room && who.role === 'host') tellStorytellers(this.ctx, room, ws);
			if (room && who.role === 'host' && !hostConnected(this.ctx, ws)) {
				const left = storytellerLeft(room, Date.now());
				if (left !== room) await this.save(left);
			}
		}
		if (who?.role === 'player' || who?.role === 'claim') {
			const room = await this.load();
			if (room && who.role === 'claim') await claimGone(this.parts, room, who.keyHash);
			else if (room) {
				for (const at of liveTowns(this.ctx, room)) {
					tellHost(at.ctx, at.room, ws);
					tellPlayers(at.ctx, at.room, ws);
					tellWatchers(at.ctx, at.room, ws);
				}
				this.ctx.waitUntil(tellWaiting(this.parts, room, ws));
			}
		}
	}

	/** The game's Pro follows who is playing (room-pro.ts), in the background. */
	private followPro(going?: WebSocket): void {
		const changed = (on: boolean, room: RoomState) => proChanged(this.parts, room, on);
		this.ctx.waitUntil(followPro(this.parts, () => this.load(), changed, { going }));
	}

	/** Stores the room and sends every device its updated view. */
	private async save(given: RoomState): Promise<void> {
		// One town's view of the room is put back in it first (`liveTown`).
		if (given.seenFrom !== undefined) throw new Error('Only one town of the room, not saved');
		const kept = await dropOldCopy(given, this.ctx.storage);
		const seated = seatedAway(this.ctx, kept);
		const room = inEachTown(seated, (seen) => settleFollowing(seen, Date.now()));
		const before = room.public?.slow && (await this.load());
		await this.ctx.storage.put('room', room);
		await this.table.follow(room);
		await followMembers(this.ctx, room);
		const towns = liveTowns(this.ctx, room);
		for (const at of towns) await followShared(at.ctx, at.room);
		// A slow game came to the table or ended, so the room is kept for longer or less, or the
		// game's next moment is another one.
		if (roomIdleMs(room) !== this.keptMs || nextRoomMoment(room) !== this.nextAt)
			await this.touch(room);
		for (const at of towns) tellWatchers(at.ctx, at.room);
		voice.followVoiceRoster(this.parts, room);
		stream.tellPagesNow(this.parts, room);
		this.followPro();
		this.ctx.waitUntil(followMarks(this.parts));
		for (const at of towns) tellViewsOf(at.ctx, at.room);
		if (before) this.ctx.waitUntil(talkByText(this.parts, before, room));
		for (const { town, ctx, room: now } of before ? towns : [])
			this.ctx.waitUntil(tellSlowNews(ctx, this.env, inTown(before!, town), now));
		// After the views: the Storyteller's device acts on what it hears first.
		this.ctx.waitUntil(tellWaiting(this.parts, room));
	}

	/** The Storyteller turned chat off: a slow game keeps none of it, the Storyteller chat either. */
	private async chatOff(): Promise<void> {
		const room = await this.load();
		if (room?.messages && keepsPrivateChat(room)) await this.save(withoutMessages(room));
	}

	private async close(): Promise<void> {
		closeAll(this.ctx, 'Room closed');
		await this.forget('closed', Date.now());
	}
}
