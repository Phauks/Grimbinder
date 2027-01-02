/**
 * The Storyteller's side of a live room (07-accounts-and-multi-device.md §4.2). The room
 * belongs to this device, not to a game: its code and host key are kept here, so the same
 * players stay in it from one game to the next.
 *
 * While a game is attached, its public projection is published on every change
 * (host-table.svelte.ts), and its grimoire to those who may see it (host-grimoire.svelte.ts).
 * Nothing a phone sends changes the grimoire until the Storyteller seats it by naming a seat on
 * the board with the phone's name (an ordinary command, in History). After that, a seated
 * player's name, avatar and frame (plan R6) go on their seat as they change them, also as
 * ordinary commands.
 */
import type { ScriptFeed, ScriptsWait } from '#lib/core/open-table/script-change.ts';
import { untrack } from 'svelte';
import { buildInfo } from '#lib/build-info.ts';
import { DEFAULT_SHARE_CHOICES } from '#lib/core/engine/index.ts';
import type { GameId, SeatId } from '#lib/core/model/index.ts';
import {
	type ClientMessage,
	type CountOffView,
	type NominationVoteHostView,
	type SecretChoiceHostView,
	type RemovedMember,
	type RoomMember,
	type ServerMessage,
	type TransferStatus,
	type TownEntry,
	type SoundFor,
	type TownSoundCommand,
	type LobbyView,
	type PartyHostView,
	type TravellerPickHostView,
	type VoteTally
} from '#lib/core/sync/room.ts';
import { isNewerBuild, ROOM_PROTOCOL } from '#lib/core/sync/room-version.ts';
import { lookForNewerBuild } from './newer-build.ts';
import type { ScriptVoteTally } from '#lib/core/sync/script-vote.ts';
import { HostScriptVote } from './host-script-vote.ts';
import type { SoundOutput } from '#lib/core/sound/soundboard.ts';
import type { OpenGame } from '#lib/features/game/session.svelte.ts';
import { townsOf } from '#lib/features/modes/game-towns.ts';
import { gameSettings } from '#lib/features/game-settings/game-settings.svelte.ts';
import { heardLines } from '#lib/features/voice/heard-lines.svelte.ts';
import type { BoardNotes } from './board-notes.ts';
import { fetchWithTimeout } from '#lib/ui/fetch.ts';
import { gameFeedback } from './game-feedback.svelte.ts';
import { spectatorGuesses } from './spectator-guesses.svelte.ts';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import { randomKey, RoomSocket } from './room-socket.svelte.ts';
import { roomImagePath } from '#lib/core/sync/room-images.ts';
import { HostListing } from '#lib/features/public-games/host-listing.svelte.ts';
import { RoomInbox } from './inbox.svelte.ts';
import { HostSpectators } from './host-spectators.svelte.ts';
import { seatPresence, type SeatPresence } from '#lib/core/sync/seat-presence.ts';
import { applyTravellerPicks } from './host-traveller-pick.ts';
import { SlowNewsLink } from './slow-news-link.ts';
import { hostRoom, inAppFrame, type StoredRoom } from './host-storage.ts';
import { HostGrimoire } from './host-grimoire.svelte.ts';
import { HostPhase } from './host-phase.svelte.ts';
import { HostTowns } from './game-towns/host-towns.svelte.ts';
import { HostStorytellers } from './storytellers/host-storytellers.svelte.ts';
import { HostTable } from './host-table.svelte.ts';
import { HostLinked } from './host-linked.ts';
import { HostNightInfo } from './host-night-info.svelte.ts';
import type { SlowVotes } from '#lib/core/sync/slow-votes.ts';
import { HostWaiting } from './host-waiting.svelte.ts';
import { deviceKey } from './room-memory.svelte.ts';
import { useOf, useOnly, type RoomGame } from './unfinished-room.ts';
import { RolesShown } from './roles-shown.svelte.ts';
import { SeatLooks } from './seat-looks.svelte.ts';
import { boardPlaces, grantSit, SeatedPhones } from './host-seating.ts';

export class RoomHost {
	code = $state<string>();
	members = $state.raw<RoomMember[]>([]);
	/**
	 * The members whose phone is connected now; undefined from a room that doesn't say, when
	 * every member counts as here. The room keeps phones from earlier games (2026-10-25).
	 */
	present = $state.raw<readonly string[]>();
	away = $state.raw<readonly string[]>([]); // Phones asleep or in the background this game.
	sameName = $state.raw<readonly string[]>([]); // Members whose name another phone also gave.
	vote = $state.raw<VoteTally>(); // The spectators' open vote and its count (Specters).
	scriptVote = $state.raw<ScriptVoteTally>(); // The vote on the next script (plan R1).
	problem = $state(false); // Opening a room failed, e.g. offline.
	opening = $state(false); // A room is being opened.
	/** In the Character Analyzer's or Features page's frame: no room is ever opened here. */
	readonly framed = inAppFrame();
	removed = $state.raw<readonly RemovedMember[]>([]); // Phones removed this game (plan J37).
	towns = $state.raw<readonly TownEntry[]>([]); // The room's Public Town displays (room-towns.ts).
	readonly rolesShown = new RolesShown(); // Players may see their own character, for a minute.
	rolesSeen = $state.raw<readonly SeatId[]>([]); // Their player held the character to see it.
	seatingOpen = $state(false); // Phones may move their own seat (plan J38).
	countOff = $state.raw<CountOffView>(); // The count off, while one is open (plan J40).
	nominationVote = $state.raw<NominationVoteHostView>(); // The open vote on a nomination.
	secretChoice = $state.raw<SecretChoiceHostView>(); // Players choosing in secret.
	#news: SlowNewsLink | undefined; // A slow game's notifications on this device (plan M198).
	/** Voice, video or chat is on, so the game is played online; undefined until the call says. */
	online = $state<boolean>();
	slowVotes = $state.raw<SlowVotes>(); // A slow game's votes, open all day (plan M198).
	party = $state.raw<PartyHostView>(); // A party game's lobby or table (core/party).
	lobby = $state.raw<LobbyView>(); // The room before a game (room-lobby.ts).
	passed = $state<string>(); // The room someone in it became the Storyteller of.
	travellerPick = $state.raw<TravellerPickHostView>(); // Travellers choosing on their phones.
	transfer = $state.raw<TransferStatus>(); // The open Room transfer (room-transfer.svelte.ts).
	onMessage: ((message: ServerMessage) => void) | undefined; // Hears the room first (transfer).
	/** The open table's scripts, while they run on this device (features/open-table/table-scripts). */
	scripts: { hear(feed: ScriptFeed | ScriptsWait): void; opened(): void; left(): void } | undefined;
	/** Players' messages and reported pictures, for the Storyteller's Messages. */
	readonly inbox = new RoomInbox((m) => this.send(m));
	readonly nightInfo = new HostNightInfo((m) => this.send(m));
	readonly waiting = new HostWaiting((m) => this.send(m));
	/** The room's place in Public games. */
	readonly listing = new HostListing((m) => this.send(m));
	readonly scriptVotes = new HostScriptVote((m) => this.send(m));
	/** Whether spectators may join (room-spectators.ts). */
	readonly spectators = new HostSpectators((m) => this.send(m));
	readonly seatLooks = new SeatLooks(); // A seat given to a spectator: its own character.
	/** The game on this device's board, as the room's devices are told it. */
	readonly table = new HostTable(this);
	/** The grimoire itself: Grim view, the final one shared, a Room transfer, an admin watching. */
	readonly grimoire = new HostGrimoire(this);
	/** Others who run the room too (plan M237). */
	readonly storytellers = new HostStorytellers(this);
	/** The towns of a game with several (plan M246). */
	readonly gameTowns = new HostTowns(this);
	/** Where the game is up to, as players see it. */
	readonly phase = new HostPhase((m) => this.send(m));
	#openingRoom: Promise<void> | undefined;
	#socket = $state.raw<RoomSocket>();
	readonly #phones = new SeatedPhones();
	readonly #linked = new HostLinked(); // Waiting for the account and the game (onceLinked).

	constructor() {
		this.#restore();
	}

	/** Comes back to the room this device keeps, if there is one. */
	#restore(): void {
		const stored = hostRoom.read();
		if (!stored?.code || !stored.key) return;
		this.rolesShown.restore(stored);
		this.storytellers.restore(stored.together);
		this.grimoire.choices = stored.grimChoices ?? DEFAULT_SHARE_CHOICES;
		this.#connect(stored);
	}

	/**
	 * Goes to the room of the game whose screens are open: a slow game's own (plan M198), or this
	 * device's usual one, as for no game at all. So the next game never lands on a slow one's
	 * table. Called before those screens, which open the room they need.
	 */
	useRoomOf(gameId: GameId | undefined): void {
		const slowGame = gameId && gameSettings.of(gameId).slow ? gameId : undefined;
		if (this.framed) return;
		// A game left half way keeps its room when another is opened, and has it back once it is.
		let moves = slowGame !== hostRoom.slowGame;
		if (gameId && !slowGame) {
			if (hostRoom.leaveUnfinished({ kind: 'game', id: gameId })) moves = true;
			if (hostRoom.bringBack({ gameId })) moves = true;
		}
		if (moves) this.#goTo(slowGame);
	}

	/** Something but `next` is about to be started: a game left half way keeps its room (M259). */
	leaveUnfinished(next?: RoomGame): void {
		if (!this.framed && hostRoom.slowGame === undefined && hostRoom.leaveUnfinished(next))
			this.#goTo(undefined);
	}

	/** Opens room `code` again, if this device put it by with its game half way. */
	bringBack(code: string): void {
		if (!this.framed && hostRoom.slowGame === undefined && hostRoom.bringBack({ code }))
			this.#goTo(undefined);
	}

	#goTo(slowGame: GameId | undefined): void {
		// Neither room is told of the other's game.
		this.clearGame();
		this.#leave();
		this.#openingRoom = undefined;
		hostRoom.use(slowGame);
		this.#restore();
	}

	get status() {
		return this.#socket?.status;
	}

	/** The trip to the room and back, in ms (Ping in Game info). */
	get roundTrip() {
		return this.#socket?.roundTrip;
	}

	get refusedReason() {
		return this.#socket?.refusedReason;
	}

	/** Opens a new room for this device; never in a frame (host-storage.ts). */
	open(): Promise<void> {
		if (this.framed) return Promise.resolve();
		if (this.#openingRoom) return this.#openingRoom;
		const opening = this.#open().finally(() => {
			if (this.#openingRoom !== opening) return;
			this.#openingRoom = undefined;
			this.opening = false;
		});
		return (this.#openingRoom = opening);
	}

	/**
	 * Opens a room unless this device already has one or is opening one. Called as soon as the
	 * Storyteller points at, focuses or presses "Players' phones", so the code and QR are ready
	 * by the time the panel shows.
	 */
	prepare(): void {
		if (!this.code && !this.#openingRoom) void this.open();
	}

	async #open(): Promise<void> {
		this.opening = true;
		this.problem = false;
		const key = randomKey();
		const { slowGame } = hostRoom;
		try {
			const response = await fetchWithTimeout('/api/rooms', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ hostKeyHash: await sha256Hex(key) })
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const { code } = (await response.json()) as { code: string };
			const room = { code, key };
			hostRoom.write(room, slowGame);
			// Its game's screens may have closed meanwhile: the room is there when they open again.
			if (slowGame === hostRoom.slowGame) this.#connect(room);
		} catch {
			if (slowGame === hostRoom.slowGame) this.problem = true;
		}
	}

	/** A new code (Trevor, 2026-10-20): the old room is deleted, its phones let go, and a new one opened. */
	async refreshRoom(): Promise<void> {
		this.close();
		await this.open();
	}

	/** Deletes the room for everyone in it. */
	close(): void {
		this.#socket?.send({ type: 'close' });
		this.#forget();
	}

	/**
	 * Tells the room of this game while it is open on this device (host-table.svelte.ts). Any
	 * open game will do, including one still in setup: phones get the script as soon as they
	 * join, before anyone has a seat.
	 */
	attach(game: OpenGame, notes?: () => BoardNotes): void {
		if (this.table.game === game) return;
		untrack(() => this.#phones.apply(game, this.members)); // Looks the room told before.
		this.#linked.run(this.code, game);
		untrack(() => {
			this.gameTowns.attach(game);
			this.storytellers.attach(game);
		});
		this.table.follow(game, notes);
	}

	/** The game that is over (End game), with how, as phones are told. */
	get ended() {
		return this.table.ended;
	}

	/** Lets the players of game `gameId` see their own characters, or hides them again. */
	showRoles(gameId: GameId, on: boolean): void {
		this.rolesShown.set(on ? gameId : undefined);
	}

	/** Opens a spectators' vote on these seats, replacing any open one. False when offline. */
	openVote(options: SeatId[], ability?: string): boolean {
		return (
			this.#socket?.send({
				type: 'open-vote',
				voteId: crypto.randomUUID(),
				options,
				...(ability ? { ability } : {})
			}) ?? false
		);
	}

	closeVote(): void {
		this.#socket?.send({ type: 'close-vote' });
	}

	/** Soundboard sounds on the devices Play on names, never this one; false when offline. */
	townSound(command: TownSoundCommand, to: SoundOutput, who?: SoundFor): boolean {
		return this.#socket?.send({ type: 'town-sound', to, ...who, ...command }) ?? false;
	}

	#connect(room: StoredRoom, game = this.table.game?.game.gameId): void {
		this.#socket?.stop();
		this.code = room.code;
		this.passed = undefined;
		this.table.board.upload(room.code);
		this.#socket = new RoomSocket(
			room.code,
			{
				type: 'hello',
				role: 'host',
				key: room.key,
				protocol: ROOM_PROTOCOL,
				builtAt: buildInfo.builtAt,
				inbox: true,
				game
			},
			(m) => this.#receive(m),
			() => {
				this.storytellers.connected();
				this.gameTowns.connected();
				this.resend();
				this.waiting.opened();
				this.#news?.opened();
			}
		);
		this.#news ??= new SlowNewsLink((message) => this.send(message), true);
	}

	/** The room's socket, for online play's call to ride (features/voice); none before a room. */
	get voiceSocket(): Pick<RoomSocket, 'send' | 'listenForVoice'> | undefined {
		return this.#socket;
	}

	/** Whether this member's phone is connected now (every member, from a room that doesn't say). */
	isHere(memberId: string): boolean {
		return this.present?.includes(memberId) ?? true;
	}

	/** Where to load the picture of the player seated at `seatId`, if they have one. */
	pictureOf(seatId: SeatId): string | undefined {
		const member = this.members.find((m) => m.seatId === seatId);
		return member && this.memberPicture(member);
	}

	/** Where to load this member's own picture, if they have one. */
	memberPicture(member: RoomMember): string | undefined {
		return member.picture && this.code ? roomImagePath(this.code, member.picture) : undefined;
	}

	/** Who is connected, for the candles beside Setup: away phones from this game count too. */
	get seatPresence(): SeatPresence {
		return seatPresence(this.members, (id) => this.isHere(id), this.away);
	}

	/** Members with no seat whose phone is connected now: spectators, or players yet to sit. */
	get connectedUnseated(): RoomMember[] {
		return this.members.filter((m) => m.seatId === undefined && this.isHere(m.memberId));
	}

	/**
	 * Members with no seat who are at the table: connected now, or away during this game (a
	 * screen turned off, bug report #3), never phones from earlier games. Name lists use it.
	 */
	get unseatedInGame(): RoomMember[] {
		return this.members.filter(
			(m) => m.seatId === undefined && (this.isHere(m.memberId) || this.away.includes(m.memberId))
		);
	}

	/** Sends to the room now; false when offline. */
	send(message: ClientMessage): boolean {
		return this.#socket?.send(message) ?? false;
	}

	/** What this device says of itself as its line to the room opens again. */
	hello(part: { game?: GameId }): void {
		this.#socket?.greet(part);
	}

	/** Lets go of the game last on the table here, so the room is never told of it again. */
	clearGame(): void {
		this.table.clear();
		this.grimoire.revealed = undefined;
	}

	/**
	 * Makes the room `code` this device's, with its new host key (Room transfer); `slowGame`'s own
	 * when it came with one, gone to as that game opens. `together` with those who run it already,
	 * in the town whose game is `game` when there are several.
	 */
	adopt(code: string, key: string, slowGame?: GameId, together?: true, game?: GameId): void {
		if (slowGame) return void hostRoom.write({ code, key }, slowGame);
		this.clearGame();
		const others = together && {};
		hostRoom.write({ code, key, ...(others && { together: others }) });
		this.storytellers.restore(others);
		this.#connect({ code, key }, game);
	}

	/** Notes what goes on in the room and who is here, for when something else is started. */
	async #noteUse(view: Extract<ServerMessage, { type: 'host-view' }>): Promise<void> {
		const { code } = this;
		if (!code) return;
		const own = (await sha256Hex(deviceKey(code))).slice(0, 24);
		const room = hostRoom.read();
		if (room?.code !== code) return;
		const use = useOf(room, view, { own, onBoard: this.table.goesOn, now: Date.now() });
		if (JSON.stringify(use) === JSON.stringify(useOnly(room))) return;
		hostRoom.write({ ...room, playing: undefined, ...use });
	}

	#receive(message: ServerMessage): void {
		this.onMessage?.(message);
		if (this.waiting.receive(message) || this.gameTowns.receive(message)) return;
		if (this.storytellers.receive(message)) return;
		if (message.type === 'host-view') {
			// A phone runs a newer build: offer it here too, through the update card.
			if (isNewerBuild(message.newestBuiltAt, buildInfo.builtAt)) lookForNewerBuild();
			this.transfer = message.transfer;
			this.#phones.apply(this.table.game, message.members);
			this.members = message.members;
			this.present = message.present;
			this.away = message.away ?? [];
			this.sameName = message.sameName ?? [];
			this.removed = message.removed ?? [];
			this.grimoire.viewers = message.grimViewers ?? [];
			this.seatingOpen = !!message.seatingOpen;
			this.countOff = message.countOff;
			this.nominationVote = message.nominationVote;
			this.secretChoice = message.secretChoice;
			this.slowVotes = message.slowVotes;
			this.nightInfo.receive(message.nightInfo);
			this.party = message.party;
			this.lobby = message.lobby;
			applyTravellerPicks(this.table.game, this.travellerPick, message.travellerPick);
			this.travellerPick = message.travellerPick;
			this.vote = message.vote;
			this.scriptVote = message.scriptVote;
			this.phase.stage = message.stage;
			this.#news?.saw(!!message.stage);
			this.rolesSeen = message.rolesSeen ?? [];
			this.inbox.receive(message);
			this.spectators.receive(message);
			void this.#noteUse(message);
			this.#linked.viewed = true;
			this.#linked.run(this.code, this.table.game);
			// Saved with the ended game, as the room forgets it once a game runs again.
			gameFeedback.receive(message);
			spectatorGuesses.receive(message);
		} else if (message.type === 'sit') {
			if (this.table.game)
				grantSit(this.table.game, this.members, message, boardPlaces(this.table.game));
		} else if (message.type === 'watchers') {
			this.grimoire.watchers = message.count;
		} else if (message.type === 'table-script') {
			this.scripts?.hear(message.feed);
		} else if (message.type === 'towns') {
			this.towns = message.towns;
		} else if (message.type === 'grimoire-wanted') {
			this.grimoire.setWanted(message.on);
		} else if (message.type === 'listing') {
			this.listing.receive(message);
		} else if (message.type === 'refused' && ['too-old', 'moved'].includes(message.reason)) {
			// The room is still this device's: kept for after the update, or for coming back.
		} else if (['refused', 'closed', 'handed-over'].includes(message.type)) {
			// The room expired, or this device no longer owns it (another took it over).
			const passed = message.type === 'handed-over' && message.lobby ? this.code : undefined;
			this.storytellers.left();
			this.#forget();
			this.passed = passed;
		}
	}

	/** Runs `run` once the room knows the account and has the game: New game's Show in (M119). */
	onceLinked(run: (room: string, title: string) => void): void {
		this.#linked.add(run);
		this.#linked.run(this.code, this.table.game);
	}

	/** Tells a room that is back, or new, everything this device has for it. */
	resend(): void {
		this.scripts?.opened();
		if (!this.storytellers.publishes) return this.table.resendEnded();
		this.table.resend();
		this.listing.resend();
		this.spectators.resend();
		this.grimoire.send();
	}

	#forget(): void {
		heardLines.leave(this.code);
		this.#leave();
		hostRoom.write(undefined);
	}

	/** Lets go of the room, which stays open and kept on this device. */
	#leave(): void {
		this.scripts?.left();
		this.#socket?.stop();
		this.#linked.viewed = false;
		this.#socket = undefined;
		this.towns = [];
		this.code = undefined;
		this.members = [];
		this.present = undefined;
		this.away = this.sameName = this.removed = [];
		this.seatingOpen = false;
		this.online = undefined;
		this.countOff = this.travellerPick = this.party = this.lobby = undefined;
		this.vote = this.scriptVote = this.nominationVote = this.transfer = undefined;
		this.phase.stage = this.slowVotes = this.secretChoice = undefined;
		this.#news?.opened();
		this.rolesShown.stop();
		this.rolesSeen = [];
		this.inbox.clear();
		this.nightInfo.clear();
		this.listing.clear();
		this.waiting.clear();
		this.storytellers.clear();
		this.gameTowns.clear();
		this.spectators.clear();
		this.table.forgetRoles();
		this.seatLooks.clear();
		this.grimoire.clear();
	}
}

let host: RoomHost | undefined;

/** This device's room, if it has opened one; created on first use. */
export function roomHost(): RoomHost {
	host ??= new RoomHost();
	return host;
}

/** Every town's game beside this one, in order: the room's, or this device's own; none with one. */
export const gameTownsOf = ({ gameTowns }: RoomHost, gameId: GameId): readonly GameId[] =>
	gameTowns.games.includes(gameId) ? gameTowns.games : townsOf(gameId);

/** Starts opening this device's room early; see `RoomHost.prepare`. */
export function prepareRoom(): void {
	roomHost().prepare();
}

/** Called wherever a game is open on the Storyteller's device, so phones follow it live. */
export function attachRoom(game: OpenGame, notes?: () => BoardNotes): void {
	roomHost().attach(game, notes);
}
