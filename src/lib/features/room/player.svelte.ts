/**
 * A player's phone in a live room (07-accounts-and-multi-device.md §4.2): it sees the
 * public table and asks the Storyteller for a name and a seat. The phone's key is its own
 * secret, kept on the device, so it is the same member when it comes back.
 */
import { acceptedRoomRules, forgetRoomRules } from '#lib/features/join-rules/accepted.svelte.ts';
import { achievementSets } from '#lib/features/achievements/achievement-sets.svelte.ts';
import { characterArt } from '#lib/features/art/art-packs.svelte.ts';
import type { CharacterId, Script } from '#lib/core/data/index.ts';
import type { GameFeedback } from '#lib/core/feedback/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import { sameFlags, shownFlags } from '#lib/core/profile/flags.ts';
import { sameAchievements, sameDetails } from '#lib/core/profile/index.ts';
import { buildInfo } from '#lib/build-info.ts';
import { sha256Hex } from '#lib/core/codes/hash.ts';
import type { PlayerView, SharedGrimoire, WaitingView } from '#lib/core/sync/room.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { removedProbe } from '#lib/core/sync/room-removed.ts';
import { parseTownSound } from '#lib/core/sync/room-sound.ts';
import { isNewerBuild, ROOM_PROTOCOL } from '#lib/core/sync/room-version.ts';
import type { ClientMessage, ScriptView, ServerMessage } from '#lib/core/sync/room-protocol.ts';
import type { PublicRule, PublicStoryteller } from '#lib/core/sync/public-projection.ts';
import type { Reaction } from '#lib/core/sync/room-chat.ts';
import { readStored, readStoredText, writeStored, writeStoredText } from '#lib/ui/stored.ts';
import { countGame } from '#lib/features/errors/counts.ts';
import { forgetRecentRoom, recentRooms, rememberRoom } from './recent-rooms.ts';
import { lookForNewerBuild } from './newer-build.ts';
import { randomKey, RoomSocket } from './room-socket.svelte.ts';
import { travellersInPlay, type TravellerInPlay } from '#lib/features/player/travellers-in-play.ts';
import { playerSettings } from '#lib/features/player/player-settings.svelte.ts';
import { avatarPicture } from '#lib/features/player/avatar-picture.svelte.ts';
import { ownHostKey } from './host-storage.ts';
import { putRoomImage } from './room-images.ts';
import { callTownPush } from './call-town-push.svelte.ts';
import { dealtSeats } from '#lib/core/town/dealt-seats.ts';
import { RoomSounds } from '#lib/features/sound/room-sounds.svelte.ts';
import { roomPacks } from '#lib/features/sound/room-packs.svelte.ts';
import { storytellerSounds } from '#lib/features/sound/storyteller-sounds.svelte.ts';
import { hearGameSound } from '#lib/features/sound/soundboard.svelte.ts';
import { heardLines } from '#lib/features/voice/heard-lines.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { mayLoad, trusted } from './room-answers.svelte.ts';
import {
	ownFilesOf,
	scriptForPhone,
	scriptFromWorkshop,
	type OwnFile
} from '#lib/core/sync/own-files.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';

const STORAGE_KEY = 'grim-games-room-player';

export function deviceKey(): string {
	const stored = readStored<{ key: string }>(STORAGE_KEY);
	if (stored?.key) return stored.key;
	const key = randomKey();
	writeStored(STORAGE_KEY, { key });
	return key;
}

/**
 * This phone's `removedProbe` for room `code`: its member id there is the start of its key's
 * hash, as the room works it out (worker/room.ts), so the room can say it removed this phone.
 */
export async function thisPhonesRemovedProbe(code: string): Promise<string> {
	return removedProbe(code, (await sha256Hex(deviceKey())).slice(0, 24));
}

/** The last name this phone asked for, to fill the field next time. */
const NAME_KEY = 'grim-games-room-name';

/**
 * This phone's player name, set in the Profile (Trevor, 2026-10-28: "Profile should also be
 * where you set your player name") or in a room. A room this phone joins without a name there
 * is given it at once.
 */
class PlayerName {
	current = $state(readStored<string>(NAME_KEY) ?? '');

	set(name: string): void {
		this.current = name;
		writeStored(NAME_KEY, name);
	}
}

export const playerName = new PlayerName();

/** The name this phone last gave a room, for its initials where no room says it. */
export function savedPlayerName(): string {
	return playerName.current;
}

/** The room this phone last joined, so /play's Room tab opens it again (Trevor, 2026-10-19). */
const LAST_ROOM_KEY = 'grim-games-room-last';

export function lastRoom(): string | undefined {
	return readStoredText(LAST_ROOM_KEY);
}

/**
 * What /play shows from the room this phone last joined (Trevor, 2026-10-19): who runs the
 * game, and the Travellers the town knows are in play. Kept on the device with the room's
 * code, and forgotten with the room.
 */
const TABLE_KEY = 'grim-games-room-table';

export interface RoomTable {
	storyteller?: string;
	/** The Storyteller's avatar, laurel and picture, for their profile (Trevor, 2026-10-31). */
	storytellerLook?: PublicStoryteller;
	travellers?: TravellerInPlay[];
	/** The game mode and special rules, for the Script tab (Trevor, 2026-10-24). */
	rules?: PublicRule[];
	/** The room's game, so notes and guesses follow the game even offline (`gameKey`). */
	gameId?: string;
	/**
	 * Seats taking characters from the bag (Travellers the town knows about left out), so the
	 * Script tab's Players breakdown shows the table's column (Trevor, 2026-10-26).
	 */
	players?: number;
	/** The Fabled and Loric in play, for their setup change in the Players counts (Trevor, 2026-10-27). */
	ruleCharacters?: string[];
}

function storedTable(code: string | undefined): RoomTable {
	const stored = readStored<RoomTable & { code: string }>(TABLE_KEY);
	if (!code || stored?.code !== code) return {};
	return {
		storyteller: stored.storyteller,
		storytellerLook: stored.storytellerLook,
		travellers: stored.travellers,
		rules: stored.rules,
		gameId: stored.gameId,
		players: stored.players,
		ruleCharacters: stored.ruleCharacters
	};
}

/** The last room's table, while it is remembered. */
export const roomTable = $state<RoomTable>(storedTable(lastRoom()));

/**
 * Where a phone keeps what it writes for one game in room `code` (its guesses and seat notes):
 * per game, so a new game in the same room starts clean (Trevor, 2026-10-25). Before the room
 * has said which game it is, the room's code alone.
 */
export function gameKey(code: string): string {
	return code === lastRoom() && roomTable.gameId ? `${code}:${roomTable.gameId}` : code;
}

function setTable(code: string, table: RoomTable): void {
	if (JSON.stringify(table) === JSON.stringify($state.snapshot(roomTable))) return;
	roomTable.storyteller = table.storyteller;
	roomTable.storytellerLook = table.storytellerLook;
	roomTable.travellers = table.travellers;
	roomTable.rules = table.rules;
	roomTable.gameId = table.gameId;
	roomTable.players = table.players;
	roomTable.ruleCharacters = table.ruleCharacters;
	const empty =
		!table.storyteller &&
		!table.storytellerLook &&
		!table.travellers?.length &&
		!table.rules?.length &&
		!table.gameId &&
		!table.players &&
		!table.ruleCharacters?.length;
	writeStored(TABLE_KEY, empty ? undefined : { code, ...table });
}

/**
 * Stops following the last room on /play, but keeps it in Your games to join again: the phone
 * opened another script from a link or an offline code (Trevor, 2026-10-27: a scanned Fall of
 * Rome turned into the last room's Bad Moon Rising once that room reconnected).
 */
export function leaveLastRoom(): void {
	const code = lastRoom();
	if (!code) return;
	heardLines.leave(code);
	writeStoredText(LAST_ROOM_KEY, undefined);
	setTable(code, {});
}

/** Forgets the last room when it is `code` (it closed, or refused this phone). */
export function forgetRoom(code: string): void {
	forgetRecentRoom(code);
	forgetRoomRules(code);
	heardLines.leave(code);
	if (lastRoom() !== code) return;
	writeStoredText(LAST_ROOM_KEY, undefined);
	setTable(code, {});
}

export class RoomPlayer {
	view = $state.raw<PlayerView>();
	/** While this phone waits to be let in (room-waiting.ts): all it knows of the room. */
	waiting = $state.raw<WaitingView>();
	/** The game's script as the room sent it, with its file's checksum (own-files.ts). */
	#script = $state.raw<ScriptView>();
	/**
	 * The game's script, once the Storyteller's device has sent it. One holding the
	 * Storyteller's own characters shows no pictures until this player trusts it (Trevor,
	 * 2026-12-18), so nothing loads from outside sites before then.
	 */
	get script(): Script | undefined {
		const sent = this.#script;
		if (!sent) return undefined;
		const file = sent.file;
		return scriptForPhone(sent.script, !file?.own || trusted(this.code, file.hash));
	}
	/**
	 * Whether joining may keep the game's script in this device's Library: not when it holds
	 * the Storyteller's own files or comes from the Workshop, which wait for Add to Library.
	 */
	get keepScript(): boolean {
		return !this.#script?.file?.own && !scriptFromWorkshop(this.view?.needs);
	}
	/**
	 * The Storyteller's own files the room offers, not on the Workshop (own-files.ts); a sound
	 * pack only on a phone that plays the Storyteller's sounds and doesn't have it.
	 */
	get ownFiles(): OwnFile[] {
		const view = this.view;
		const sent = this.#script;
		return ownFilesOf(
			view?.art,
			sent && { name: sent.script.meta?.name, file: sent.file },
			view?.needs,
			storytellerSounds.on ? roomPacks.missing : []
		);
	}
	/** The finished grimoire, once the Storyteller shares it after the game (plan R5). */
	revealed = $state.raw<{ gameId: string; grimoire: SharedGrimoire }>();
	/** The whole grimoire, live, while the Storyteller gives this phone Grim view (2026-11-16). */
	grimView = $state.raw<SharedGrimoire>();
	/** The Grimoire this player looks at for their night step (`view.nightInfo`), and which it is. */
	nightGrimoire = $state.raw<{ id: string; grimoire: SharedGrimoire }>();
	/**
	 * Times the Storyteller handed this phone's account the room (plan F14): each one opens
	 * Room transfer with no code (JoinPanel).
	 */
	transferOffers = $state(0);
	/** Hears the room first (room-lobby.svelte.ts: this phone becomes the Storyteller). */
	onMessage: ((message: ServerMessage) => void) | undefined;
	/** Pictures this phone reported, by hash, so its menu says so (no success popup). */
	reported = $state.raw<readonly string[]>([]);
	/** The game last checked against History, and whether it had ended, so each is told once. */
	#kept: string | undefined;
	/** What History keeps of the games played here goes one step after another. */
	#keeping: Promise<unknown> = Promise.resolve();
	readonly code: string;
	readonly #socket: RoomSocket;
	readonly #key = deviceKey();
	/** The look last sent, and the picture uploaded for which game, so neither repeats. */
	#lastLook: string | undefined;
	#uploaded: { game: string; image: Blob; hash: Promise<string> } | undefined;
	/** The Profile's name was offered to this room, so it is not sent again. */
	#offeredName = false;
	/** Stops telling the room about Back to town alerts and the app being on screen (plan U12). */
	readonly #stopPush: () => void;
	/** The Storyteller's sounds, when Play on includes players' phones (Trevor, 2026-10-30). */
	readonly sounds = new RoomSounds(
		'phones',
		// One not on the Workshop loads only once this player trusts it (Trevor, 2026-12-18).
		(pack) => !pack.own || trusted(this.code, pack.hash)
	);

	/**
	 * Keeps a game as it ends for this phone's own History (Trevor, 2026-12-23), and drops one
	 * the Storyteller reopened.
	 */
	#keepPlayed(view: PlayerView): void {
		const { gameId, ended, me } = view;
		if (!gameId || !me?.seatId) return;
		const now = JSON.stringify([
			gameId,
			me.seatId,
			view.role,
			!!this.#script,
			ended && [ended, view.public?.history]
		]);
		if (now === this.#kept) return;
		this.#kept = now;
		const { script } = this;
		this.#keep((history) => history.keepPlayed(view, script));
	}
	#keepShared(gameId: string, grimoire: SharedGrimoire | undefined): void {
		this.#keep((history) => history.keepShared(gameId, grimoire));
	}
	#keep(act: (history: typeof import('#lib/features/history/played-games.ts')) => Promise<void>) {
		this.#keeping = this.#keeping
			.then(() => import('#lib/features/history/played-games.ts'))
			.then(act)
			.catch((e: unknown) => reportError(e, { area: 'history' }));
	}

	/** The room's socket, for online play's call to ride (features/voice). */
	get voiceSocket(): Pick<RoomSocket, 'send' | 'listenForVoice'> {
		return this.#socket;
	}

	constructor(code: string) {
		this.code = code;
		writeStoredText(LAST_ROOM_KEY, code);
		/** Joining counts once: not each time this phone comes back to the room. */
		let joining = !recentRooms().some((room) => room.code === code);
		rememberRoom(code);
		this.#socket = new RoomSocket(
			code,
			{
				type: 'hello',
				role: 'player',
				key: this.#key,
				protocol: ROOM_PROTOCOL,
				builtAt: buildInfo.builtAt,
				// The listed room's rules this phone accepted, if it has any (core/join-rules).
				...withAccepted(code),
				...ownHostKey(code)
			},
			(m) => {
				this.onMessage?.(m);
				if (m.type === 'refused' || m.type === 'closed') {
					this.waiting = undefined;
					heardLines.leave(code);
				}
				if (m.type === 'waiting-view') {
					const first = !this.waiting;
					this.waiting = m;
					this.#offerName(m.me.name);
					if (first) void this.sendLook();
				} else if (m.type === 'player-view') {
					this.waiting = undefined;
					// Another player has this name: say so once, so the player can change it.
					if (m.shownAs && m.shownAs !== this.view?.shownAs && m.me.name) {
						toast(
							t('room.nameShared', { name: m.me.name }),
							t('room.nameSharedDetail', { name: m.shownAs })
						);
					}
					this.view = m;
					if (joining && m.me?.name) {
						joining = false;
						countGame('game-joined');
					}
					// A pack not on the Workshop loads only once this player trusts it (Trevor, 2026-12-18).
					characterArt.offer(this.code, mayLoad(this.code, m.art) ? m.art : undefined);
					this.sounds.offer(this.code, m.soundPacks ?? []);
					this.sounds.follow(m.public);
					this.#offerName(m.me?.name);
					// The Storyteller's app is newer: offer its build (Trevor, 2026-10-26: nudge, never block).
					if (isNewerBuild(m.storytellerBuiltAt, buildInfo.builtAt)) lookForNewerBuild();
					// The game runs again, or a new one began: the finished grimoire goes.
					if (!m.ended) this.revealed = undefined;
					this.#keepPlayed(m);
					// Grim view taken away: the grimoire goes at once.
					if (!m.grimView) this.grimView = undefined;
					// Closed, taken back or dawn: the night step's Grimoire goes at once.
					if (m.nightInfo?.id !== this.nightGrimoire?.id) this.nightGrimoire = undefined;
					const storyteller = m.public?.storytellerName?.trim();
					const storytellerLook = m.public?.storyteller;
					const travellers = travellersInPlay(m.public?.seats ?? []);
					const rules = m.public?.rules;
					const players = dealtSeats(m.public?.seats ?? []).dealt;
					const ruleCharacters = m.public?.ruleCharacters;
					setTable(code, {
						...(storyteller ? { storyteller } : {}),
						...(storytellerLook ? { storytellerLook } : {}),
						...(travellers.length ? { travellers } : {}),
						...(rules?.length ? { rules } : {}),
						...(m.gameId ? { gameId: m.gameId } : {}),
						...(players ? { players } : {}),
						...(ruleCharacters?.length ? { ruleCharacters } : {})
					});
				} else if (m.type === 'script') {
					this.#script = m;
					if (this.view) this.#keepPlayed(this.view);
				} else if (m.type === 'grimoire') {
					if (this.view?.grimView) this.grimView = m.grimoire;
				} else if (m.type === 'night-grimoire') {
					this.nightGrimoire = { id: m.id, grimoire: m.grimoire };
				} else if (m.type === 'reveal') {
					this.revealed = { gameId: m.gameId, grimoire: m.grimoire };
					this.#keepShared(m.gameId, m.grimoire);
				} else if (m.type === 'unreveal') {
					if (this.revealed?.gameId === m.gameId) this.revealed = undefined;
					this.#keepShared(m.gameId, undefined);
				} else if (m.type === 'call-town') {
					hearGameSound(m.sound, 'townCall', { buzz: true });
					toast(t('room.callTownHeard'));
				} else if (m.type === 'town-sound') {
					const command = parseTownSound(m);
					if (command) this.sounds.hear(command);
				} else if (m.type === 'transfer-offer') {
					this.transferOffers++;
				} else if (m.type === 'message-delivered') {
					// One-way, the only trace a sent message leaves on the phone (Trevor, 2026-10-28);
					// two-way, the message itself shows in the chat.
					if (!m.delivered || !this.view?.twoWay)
						toast(t(m.delivered ? 'room.message.delivered' : 'room.message.notDelivered'));
				}
			},
			() => {
				this.#lastLook = undefined;
				void this.sendLook();
				this.#sendShowing();
				// Only a phone with alerts on says so; one that turned them off unsubscribed, so
				// the room forgets its address the next time it calls.
				if (callTownPush.address)
					this.#socket.send({ type: 'push', address: callTownPush.address });
			}
		);
		const showing = () => this.#sendShowing();
		document.addEventListener('visibilitychange', showing);
		const stopListening = callTownPush.listen((address) =>
			this.#socket.send({ type: 'push', ...(address ? { address } : {}) })
		);
		this.#stopPush = () => {
			document.removeEventListener('visibilitychange', showing);
			stopListening();
		};
	}

	/** No name in this room yet: the Profile's name goes, once. */
	#offerName(name: string | undefined): void {
		if (name || !playerName.current || this.#offeredName) return;
		this.#offeredName = true;
		this.setName(playerName.current);
	}

	/** A phone showing the app hears Back to town on its socket, so it isn't pushed it too. */
	#sendShowing(): void {
		this.#socket.send({ type: 'showing', on: document.visibilityState === 'visible' });
	}

	/**
	 * Tells the room this phone's avatar, frame, picture (plan R6), tag-line and details
	 * (2026-11-01) when they differ from
	 * what it has: on every connect, and when the player picks again. The picture is uploaded
	 * once a game, since the room deletes one the Storyteller took away; a look the room turned
	 * down is not sent again until something in it changes.
	 */
	async sendLook(): Promise<void> {
		const { avatar, frame, pronouns, flavour: tagline, details } = playerSettings.current;
		const flags = shownFlags(playerSettings.current.flags);
		const achievements = achievementSets.profile;
		const picture = await this.#picture();
		const { me } = this.view ?? this.waiting ?? {};
		if (
			me &&
			me.avatar === avatar &&
			me.frame === frame &&
			me.picture === picture &&
			sameFlags(me.flags, flags) &&
			me.pronouns === pronouns &&
			me.tagline === tagline &&
			sameDetails(me.details, details) &&
			sameAchievements(me.achievements, achievements)
		)
			return;
		const look = JSON.stringify([
			this.view?.gameId,
			avatar,
			frame,
			picture,
			flags,
			pronouns,
			tagline,
			details,
			achievements
		]);
		if (look === this.#lastLook) return;
		const sent = this.#socket.send({
			type: 'look',
			...(avatar ? { avatar } : {}),
			...(frame ? { frame } : {}),
			...(picture ? { picture } : {}),
			...(flags ? { flags } : {}),
			...(pronouns ? { pronouns } : {}),
			...(tagline ? { tagline } : {}),
			...(details?.length ? { details } : {}),
			...(achievements.length ? { achievements } : {})
		});
		if (sent) this.#lastLook = look;
	}

	/** This phone's picture's name in the room, uploading it first; undefined without one. */
	async #picture(): Promise<string | undefined> {
		const blob = avatarPicture.blob();
		if (!blob || !(this.view ?? this.waiting)) return undefined;
		const game = this.view?.gameId ?? '';
		try {
			const image = await blob;
			const known = this.#uploaded;
			if (known?.game === game && known.image === image) return await known.hash;
			const hash = putRoomImage(this.code, this.#key, image);
			this.#uploaded = { game, image, hash };
			return await hash;
		} catch {
			// Offline or turned down: the initials stand in, and the next connect tries again.
			this.#uploaded = undefined;
			return undefined;
		}
	}

	/** Reports the picture on another player's seat to the Storyteller (2026-10-27). */
	reportPicture(seatId: SeatId): boolean {
		const hash = this.view?.pictures?.[seatId];
		if (!hash || !this.#socket.send({ type: 'report-picture', seatId })) return false;
		this.reported = [...this.reported, hash];
		return true;
	}

	get status() {
		return this.#socket.status;
	}

	get refusedReason() {
		return this.#socket.refusedReason;
	}

	get savedName(): string {
		return savedPlayerName();
	}

	/** Sets this phone's name in the room; the Storyteller seats it (no approval, 2026-10-26). */
	setName(name: string): boolean {
		playerName.set(name);
		return this.#socket.send({ type: 'request', name });
	}

	/** Sends to the room now; false when offline. */
	send(message: ClientMessage): boolean {
		return this.#socket.send(message);
	}

	leaveSeat(): void {
		this.#socket.send({ type: 'leave-seat' });
	}

	/** Leaves the room for good (room-connection.ts `leaveRoom`); false while not connected. */
	leave(): boolean {
		return this.#socket.send({ type: 'leave' });
	}

	/** A spectator's choice in the open vote (Specters); a new choice replaces the last. */
	vote(choice: SeatId): boolean {
		const voteId = this.view?.vote?.voteId;
		return voteId ? this.#socket.send({ type: 'vote', voteId, choice }) : false;
	}

	/** This player's own hand in the open vote on a nomination. */
	raiseHand(up: boolean): boolean {
		const voteId = this.view?.nominationVote?.voteId;
		return voteId ? this.#socket.send({ type: 'raise-hand', voteId, up }) : false;
	}

	/** Nominates `nominee`, whom the room says this phone may (`view.nominate`). */
	nominate(nominee: SeatId): boolean {
		return this.#socket.send({ type: 'nominate', voteId: crypto.randomUUID(), nominee });
	}

	/** This phone's ballot in the script vote (plan R1); a new one replaces the last. */
	scriptBallot(choices: string[]): boolean {
		const voteId = this.view?.scriptVote?.voteId;
		return voteId ? this.#socket.send({ type: 'script-ballot', voteId, choices }) : false;
	}

	/** Asks the Storyteller's board to seat this phone (plan J38): in a seat's place, or an open one. */
	askSeat(
		message:
			| { type: 'sit'; onto: SeatId }
			| { type: 'sit'; place: { x: number; y: number } }
			| { type: 'claim-seat'; seatId: SeatId }
	) {
		return this.#socket.send(message);
	}

	/**
	 * Count off (plan J40): the number this player counted to, going clockwise; `null` lets it go.
	 * `free`: only if no one holds it yet.
	 */
	count(number: number | null, free?: true): boolean {
		return this.#socket.send({ type: 'count', number, ...(free ? { free } : {}) });
	}

	/** One move in the room's party game (core/party); the room checks it is this phone's to make. */
	partyAct(action: unknown): boolean {
		return this.#socket.send({ type: 'party-act', action });
	}

	/** Travellers choose (room-traveller-pick.ts): holds one, or `null` lets this phone's go. */
	holdTraveller(characterId: CharacterId | null): boolean {
		const pickId = this.view?.travellerPick?.pickId;
		return pickId ? this.#socket.send({ type: 'hold-traveller', pickId, characterId }) : false;
	}

	/** Sends the Traveller this phone holds; only the Storyteller changes it after that. */
	confirmTraveller(): boolean {
		const pickId = this.view?.travellerPick?.pickId;
		return pickId ? this.#socket.send({ type: 'confirm-traveller', pickId }) : false;
	}

	/** Tells the Storyteller this player has seen their character (Trevor, 2026-10-26). */
	roleSeen(): void {
		this.#socket.send({ type: 'role-seen' });
	}

	/** Feedback on the game that ended (plan R4); a new one replaces the last. */
	sendFeedback(feedback: GameFeedback): boolean {
		const gameId = this.view?.endedGameId;
		return gameId ? this.#socket.send({ type: 'feedback', gameId, feedback }) : false;
	}

	/** Who this spectator thinks is evil now (plan M174); the room keeps it to itself. */
	sendGuess(picks: SeatId[], lead?: SeatId): boolean {
		const gameId = this.view?.gameId;
		if (!gameId || !this.view?.guesses) return false;
		return this.#socket.send({ type: 'guess', gameId, picks, ...(lead ? { lead } : {}) });
	}

	/**
	 * A message to the Storyteller (Trevor, 2026-10-27), only while their app takes them.
	 * One-way, it is not kept anywhere on this phone: once sent, the player can't see it again;
	 * two-way, it comes back in this phone's own chat (`view.messages`), and `replyTo` answers a
	 * line of it.
	 */
	sendMessage(text: string, consult = false, replyTo?: string): boolean {
		if (!this.view?.inbox || (!text.trim() && !consult)) return false;
		return this.#socket.send({
			type: 'message',
			text,
			...(consult ? { consult } : {}),
			...(replyTo && this.view.twoWay ? { replyTo } : {})
		});
	}

	/** Changes this phone's own line of its Storyteller chat, or reacts to one (two-way). */
	changeMessage(
		change:
			| { type: 'message-edit'; id: string; text: string }
			| { type: 'message-react'; id: string; emoji: Reaction; on: boolean }
			| { type: 'message-pin'; id: string; on: boolean }
	): boolean {
		return !!this.view?.twoWay && this.#socket.send(change);
	}

	stop(): void {
		characterArt.withdraw(this.code);
		this.#stopPush();
		this.#socket.stop();
		this.sounds.stop();
	}
}

function withAccepted(code: string): { rules?: number } {
	const at = acceptedRoomRules(code)?.rules.at;
	return at === undefined ? {} : { rules: at };
}
