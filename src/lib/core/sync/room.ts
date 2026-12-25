/**
 * The live room players join from their phones (07-accounts-and-multi-device.md §4.2):
 * its stored state, the messages devices and the room exchange, and the pure rules the
 * `Room` Durable Object applies. Shared by the Worker and the app so both sides agree.
 *
 * The room holds public state only, unless the Storyteller turns on the view-only grimoire
 * link (`SharedGrimoire`) or players' own characters (`RoomRoles`). Phones ask (a name, a seat); the Storyteller approves, and only
 * then does the grimoire change, through its own commands.
 */
import { readItemLanguages } from '#lib/core/workshop/languages/item-languages.ts';
import { isAlignmentId, type Alignment, type Script } from '#lib/core/data/index.ts';
import type { AvatarId } from '#lib/core/avatars/index.ts';
import type { FrameId } from '#lib/core/frames/index.ts';
import type { ShownFlags } from '#lib/core/profile/flags.ts';
import type { ProfileDetail, ShownAchievement } from '#lib/core/profile/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import { feedbackView, type MemberFeedback } from './room-feedback.ts';
import type { ScriptVote } from './script-vote.ts';
import type { ClientMessage, HostView, PlayerView, TownView, VoteTally } from './room-protocol.ts';
import { closeScriptVote, scriptVoteCount } from './room-script-vote.ts';
import { memberRole, memberRoleUntil, seatsSeen, seatTaken, type RoomRoles } from './room-roles.ts';
import { lookOf, seatWords, withStorytellerNameColour } from './room-look.ts';
import { tableFlags, withStorytellerFlags } from './room-flags.ts';
import { statsOfMember, withSeatStats, type SeatStats } from './room-stats.ts';
import {
	pictureReports,
	seatPictures,
	withoutPictureVerdicts,
	type RoomPictures
} from './room-pictures.ts';
import { mayMessage, withoutMessages, type PlayerMessage } from './room-messages.ts';
import { ownChat } from './storyteller-chat.ts';
import { numberedNames, sameNameIds, withNumberedNames } from './room-names.ts';
import { MAX_MEMBERS } from './room-presence.ts';
import { seatPresence } from './seat-presence.ts';
import { grimViewersOf } from './shared-grimoire.ts';
import type { SlowStage } from './slow-stage.ts';
import { standInView, type StandIn } from './room-stand-in.ts';
import { guessView, keepGuessesOf, type RoomGuesses } from './room-guesses.ts';
import { transferCheck, type RoomTransfer } from './room-transfer.ts';
import { withoutRemoved, type RemovedMember } from './room-removed.ts';
import { setSeatingOpen } from './room-seating-open.ts';
import type { RoomArt } from './room-art.ts';
import type { RoomSoundPack } from './room-sound-packs.ts';
import type { RoomNeed } from './room-needs.ts';
import { countOffView, endCountOff, type CountOff } from './room-count-off.ts';
import {
	closeNominationVote,
	keepNominationVote,
	nominationVoteHostView,
	nominationVoteView,
	nominationsFor,
	type NominationOffer,
	type NominationVote
} from './room-nomination-vote.ts';
import { partyHostView, partyPlayerView, type RoomParty } from './room-party.ts';
import type { RoomWaiting } from './room-waiting.ts';
import { withoutStoppedNames } from './room-words.ts';
import { closeLobby, isStorytellersOwn, lobbyView, type RoomLobby } from './room-lobby.ts';
import {
	keepNightInfo,
	nightInfoHostView,
	nightInfoPlayerView,
	type NightInfo
} from './room-night-info.ts';
import {
	closeTravellerPick,
	travellerPickHostView,
	travellerPickPlayerView,
	type TravellerPick
} from './room-traveller-pick.ts';

export {
	isSharedGrimoire,
	MAX_GRIMOIRE_BYTES,
	grimViewersOf,
	setGrimViewers,
	type SharedGrimoire
} from './shared-grimoire.ts';
export { join, markHere } from './room-presence.ts';
export {
	nightInfoMessage,
	openNightGrimoires,
	type NightGrimoireView,
	type NightInfoCard,
	type NightInfoGiven,
	type NightInfoStatus,
	type NightInfoView
} from './room-night-info.ts';
const MAX_PLAYER_NAME_LENGTH = 40;
/** A script's own characters (homebrew) carry their text and images, so it can be large. */
export const MAX_SCRIPT_BYTES = 256 * 1024;

/** A phone in the room, known by a short hash of its own secret key. */
export interface RoomMember {
	memberId: string;
	/** The name the Storyteller approved. */
	name?: string;
	/** The seat the Storyteller approved, in the current game. */
	seatId?: SeatId;
	/**
	 * The avatar and frame the player picked on their phone (plan R6, L4). Purely decorative,
	 * so no approval: the Storyteller's device puts them on the member's seat.
	 */
	avatar?: AvatarId;
	frame?: FrameId;
	/** Their own picture in the room (room-pictures.ts), by its hash; initials when absent. */
	picture?: string;
	/** The flags they show the people they play with (room-flags.ts); absent when none. */
	flags?: ShownFlags;
	/** The colour of their name where people talk (core/profile/name-colour.ts). */
	nameColour?: string;
	/** Their pronouns, as they wrote them (Trevor, 2026-12-22); absent when they wrote none. */
	pronouns?: string;
	/** The tag-line and details on their profile (Trevor, 2026-11-01); absent when they wrote none. */
	tagline?: string;
	details?: ProfileDetail[];
	/** The earned achievements they show on their profile (2026-12-18); absent when none. */
	achievements?: ShownAchievement[];
	/**
	 * The game on the table when this phone was last connected. A phone that sleeps or goes to
	 * the background stays in that game's name lists (`HostView.away`) until it comes back.
	 */
	game?: string;
}

export interface RoomState {
	/** The stored shape's version (room-state.ts). */
	schemaVersion?: number;
	/** SHA-256 (hex) of the Storyteller's host key. */
	hostKeyHash: string;
	/** The game whose public state is shown; a new game clears everyone's seat. */
	gameId?: string;
	public?: PublicGameState;
	/** The Storyteller's own flags, never part of `public`, which everyone is sent (room-flags.ts). */
	storytellerFlags?: ShownFlags;
	/** The colour of the Storyteller's name where people talk. */
	storytellerNameColour?: string;
	/** Each seat's stats that only its own player is told, never part of `public` (room-stats.ts). */
	seatStats?: SeatStats;
	members: RoomMember[];
	/** A spectators' vote the Storyteller has open (Specters), if any. */
	vote?: SpectatorVote;
	/**
	 * Members the Storyteller let see the whole grimoire, live (Grim view; Trevor, 2026-11-16:
	 * a switch per person on Players, in place of a password).
	 */
	grimViewers?: string[];
	/** The current game is over, as the Storyteller ended it; a new game clears it. */
	ended?: GameOver;
	/** The Storyteller is choosing the next script (plan R1); a new game clears it. */
	choosing?: true;
	/** The room's vote on the next script, while the Storyteller has it open. */
	scriptVote?: ScriptVote;
	/** Players' feedback on the ended game, one per member; cleared with `ended`. */
	feedback?: MemberFeedback[];
	/** Spectators' guesses at who is evil, seen by nobody else until the game is over. */
	guesses?: RoomGuesses;
	/** Each seat's own character, for its own phone (Trevor, 2026-10-26); per game. */
	roles?: RoomRoles;
	/** When the Storyteller's app was built (room-version.ts). */
	storytellerBuiltAt?: string;
	/** The newest build a phone joined with (room-version.ts `setNewestBuild`). */
	newestBuiltAt?: string;
	/** Reports of players' pictures and the Storyteller's verdicts, this game (room-pictures.ts). */
	pictures?: RoomPictures;
	/** Players' messages to the Storyteller, this game (room-messages.ts). */
	messages?: PlayerMessage[];
	/** The Storyteller's app shows messages, so phones may send them. */
	inbox?: true;
	/**
	 * The Storyteller chat goes both ways now, as the game says for how it is played
	 * (storyteller-chat.ts); one-way when absent.
	 */
	storytellerTwoWay?: true;
	/** The Storyteller stopped spectators (members with no seat) messaging (room-messages.ts). */
	spectatorsMuted?: true;
	/** The Storyteller keeps out new spectators (room-spectators.ts). */
	noSpectators?: true;
	/** A room transfer the Storyteller has open (room-transfer.ts). */
	transfer?: RoomTransfer;
	/** Phones the Storyteller removed this game (room-removed.ts); a new game clears it. */
	removed?: RemovedMember[];
	/** Phones may move their own seat (room-seating-open.ts, plan J38); a new game locks it. */
	seatingOpen?: true;
	/** A count off the Storyteller has open (room-count-off.ts, plan J40); a new game ends it. */
	countOff?: CountOff;
	/** The vote on a nomination the Storyteller has open (room-nomination-vote.ts). */
	/** Who may nominate whom from their own phone, in a game whose players nominate. */
	nominating?: NominationOffer;
	nominationVote?: NominationVote;
	/** What the Storyteller gave single players on their own devices (room-night-info.ts). */
	nightInfo?: NightInfo[];
	/** Travellers choosing on their phones (room-traveller-pick.ts); a new game closes it. */
	travellerPick?: TravellerPick;
	/** The character art pack the Storyteller's device offers phones (room-art.ts). */
	art?: RoomArt;
	/** The sound packs the game's moments play, kept for its devices (room-sound-packs.ts). */
	soundPacks?: RoomSoundPack[];
	/** The Workshop items the Storyteller's game uses, at its versions (room-needs.ts). */
	needs?: RoomNeed[];
	/** A game with no Storyteller the room runs itself (room-party.ts), or its lobby. */
	party?: RoomParty;
	/** The room before a game: where its people are and who its Storyteller is (room-lobby.ts). */
	lobby?: RoomLobby;
	/** When a slow game's Storyteller was last here, and who offers to run it (room-stand-in.ts). */
	storytellerLeftAt?: number;
	/** How long a slow game's day or night goes on (slow-stage.ts). */
	stage?: SlowStage;
	standIn?: StandIn;
	/** Who waits to be let in, while the Storyteller has a waiting room (room-waiting.ts). */
	waiting?: RoomWaiting;
}

/**
 * A finished game, as End game saved it (Trevor, 2026-10-18): who won and how. The table is
 * told at the end anyway, so phones see it, and the room stays open for what comes after.
 */
export interface GameOver {
	gameId: string;
	winner?: Alignment;
	/** How it ended (`EndReason`): `demon-dead`, `two-alive`, `character:<id>` or `other`. */
	reason?: string;
	/**
	 * The game's result page the Storyteller's device shared (a recap id, `/recap/<id>`): who
	 * won and each seat's character, no names, for players to share (plan R4).
	 */
	result?: string;
}

/** A shared recap's id: 128 random bits in base64url (recap-share-api.ts). */
const RESULT_ID = /^[A-Za-z0-9_-]{22}$/;

/** The longest end reason a game-over message carries: `character:` and an id. */
const MAX_END_REASON = 80;

/**
 * Specters (https://www.youtube.com/watch?v=-R34QbIgDh8): spectators share one ability and
 * vote on how it is used. A spectator is a member without a seat. The Storyteller opens a
 * vote with the seats it can pick, reads the tally, and decides; the room only counts.
 */
export interface SpectatorVote {
	voteId: string;
	options: SeatId[];
	/** What the vote is for, as the Storyteller set it: the shared ability. */
	ability?: string;
	/** One choice per spectator, by member id. */
	votes: Record<string, SeatId>;
}

/** At most this many options in a vote: one per seat. */
const MAX_VOTE_OPTIONS = MAX_MEMBERS;
/** The longest ability text a vote carries. */
const MAX_VOTE_ABILITY = 500;

export { receiveFeedback, type FeedbackView, type MemberFeedback } from './room-feedback.ts';
export * from './room-preview.ts';
export { roleSeen, setRoles, type RoomRoles } from './room-roles.ts';
export * from './room-version.ts';
export * from './room-sound.ts';
export * from './room-push.ts';
export { setLook } from './room-look.ts';
export { judgePicture, reportPicture } from './room-pictures.ts';
export {
	sendMessage,
	setInbox,
	setSpectatorMessages,
	type PlayerMessage
} from './room-messages.ts';
export {
	castScriptBallot,
	closeScriptVote,
	endScriptVote,
	openScriptVote,
	showScriptVoteTally
} from './room-script-vote.ts';
export type * from './room-protocol.ts';
export * from './room-transfer.ts';
export * from './room-removed.ts';
export * from './room-towns.ts';
export * from './room-seating-open.ts';
export * from './room-count-off.ts';
export * from './room-nomination-vote.ts';
export {
	partyAct,
	partyHostMessage,
	type PartyHostView,
	type PartyMessage,
	type PartyPlayerView
} from './room-party.ts';
export * from './room-traveller-pick.ts';
export * from './room-lobby.ts';
export * from './room-waiting.ts';

/**
 * A light shape check of a script from the Storyteller's device: the room only stores and
 * relays it, and each phone loads it through its own script loader.
 */
export function isScript(value: unknown): value is Script {
	if (typeof value !== 'object' || value === null) return false;
	const { entries } = value as { entries?: unknown };
	return (
		Array.isArray(entries) &&
		entries.every(
			(e) =>
				typeof e === 'object' &&
				e !== null &&
				((e.kind === 'official' && typeof e.id === 'string') ||
					(e.kind === 'custom' && typeof e.character === 'object' && e.character !== null))
		)
	);
}

/**
 * A script as the room passes it on: its languages are read whole here, or left out when any
 * part of them is wrong, so each device can show them as they come.
 */
export function relayedScript(script: Script): Script {
	const { languages, ...rest } = script;
	const read = readItemLanguages(languages);
	return read ? { ...rest, languages: read } : rest;
}

/** A script the Storyteller's device sends: without its languages when they don't fit. */
export function scriptToSend(script: Script): Script {
	// Room for the message around it.
	if (!script.languages || JSON.stringify(script).length < MAX_SCRIPT_BYTES - 1024) return script;
	const rest = { ...script };
	delete rest.languages;
	return rest;
}

export function newRoom(hostKeyHash: string): RoomState {
	return { hostKeyHash, members: [] };
}

/**
 * What the Storyteller's device sees. `present` holds the members whose phone is connected
 * now; counts leave out the others, unless they have already voted.
 */
export function hostView(room: RoomState, present?: ReadonlySet<string>): HostView {
	// The Storyteller's own place among the people of the Room is not a player of their game.
	const members = withNumberedNames(room, present).filter(
		(m) => m.seatId || !isStorytellersOwn(room, m.memberId)
	);
	const view: HostView = { ...guessView(room), type: 'host-view', members };
	if (room.stage) view.stage = room.stage;
	if (view.guessed) view.guessedGameId = room.gameId;
	const here = (m: RoomMember, voted: boolean) => !present || present.has(m.memberId) || voted;
	if (room.vote) {
		const votes = room.vote.votes;
		view.vote = tally(room, room.vote, (m) => here(m, votes[m.memberId] !== undefined));
	}
	if (room.feedback?.length && room.ended) {
		view.feedback = room.feedback.map((f) => feedbackView(room, f));
		view.feedbackGameId = room.ended.gameId;
	}
	if (room.scriptVote) view.scriptVote = scriptVoteCount(room, present);
	const sameName = sameNameIds(room, present);
	if (sameName.length) view.sameName = sameName;
	if (present) {
		view.present = room.members.flatMap((m) => (present.has(m.memberId) ? [m.memberId] : []));
		view.away = awayInGame(room, present);
	}
	if (room.roles) view.rolesSeen = seatsSeen(room);
	const reports = pictureReports(room);
	if (reports.length) view.pictureReports = reports;
	if (room.messages?.length) view.messages = room.messages;
	if (room.spectatorsMuted) view.spectatorsMuted = true;
	if (room.noSpectators) view.noSpectators = true;
	if (room.removed?.length) view.removed = room.removed;
	if (room.newestBuiltAt) view.newestBuiltAt = room.newestBuiltAt;
	if (room.seatingOpen) view.seatingOpen = true;
	const grimViewers = grimViewersOf(room);
	if (grimViewers.length) view.grimViewers = grimViewers;
	if (room.countOff) view.countOff = countOffView(room, present);
	const nominationVote = nominationVoteHostView(room);
	if (nominationVote) view.nominationVote = nominationVote;
	const party = partyHostView(room, Date.now(), present);
	if (party) view.party = party;
	const lobby = lobbyView(room, present);
	if (lobby) view.lobby = lobby;
	const travellers = travellerPickHostView(room);
	if (travellers) view.travellerPick = travellers;
	const nightInfo = nightInfoHostView(room);
	if (nightInfo.length) view.nightInfo = nightInfo;
	if (room.transfer) {
		const { endsAt, tries, asking, offeredTo } = room.transfer;
		view.transfer = { endsAt, tries };
		if (offeredTo) view.transfer.offered = offeredTo;
		if (asking) {
			const check = transferCheck(asking.keyHash);
			view.transfer.asking = asking.name ? { name: asking.name, check } : { check };
		}
	}
	return view;
}

/** Phones not connected now that were in the game on the table: a screen locked or put away. */
function awayInGame(room: RoomState, present: ReadonlySet<string>): string[] {
	return room.members.flatMap((m) =>
		!present.has(m.memberId) && m.game === room.gameId ? [m.memberId] : []
	);
}

const isSpectator = (m: RoomMember) => m.seatId === undefined;

function tally(
	room: RoomState,
	vote: SpectatorVote,
	counted: (m: RoomMember) => boolean
): VoteTally {
	const spectators = room.members.filter((m) => isSpectator(m) && counted(m));
	const counts = Object.fromEntries(vote.options.map((o) => [o, 0])) as Record<SeatId, number>;
	let voted = 0;
	for (const m of spectators) {
		const choice = vote.votes[m.memberId];
		if (choice === undefined || !(choice in counts)) continue;
		counts[choice]++;
		voted++;
	}
	return {
		voteId: vote.voteId,
		options: vote.options,
		counts,
		voted,
		spectators: spectators.length
	};
}

/**
 * What one player's phone sees. `present` is as for hostView, so a count players are shown
 * matches the Storyteller's.
 */
export function playerView(
	room: RoomState,
	memberId: string,
	present?: ReadonlySet<string>
): PlayerView {
	const me = room.members.find((m) => m.memberId === memberId) ?? { memberId };
	const view: PlayerView = {
		...guessView(room, memberId),
		type: 'player-view',
		me,
		takenSeats: room.members.flatMap((m) => (m.seatId ? [m.seatId] : [])),
		presence: seatPresence(
			room.members,
			(id) => !present || present.has(id),
			present ? awayInGame(room, present) : []
		)
	};
	if (room.public) view.public = room.public;
	if (room.gameId) view.gameId = room.gameId;
	const shownAs = numberedNames(room, present)[memberId];
	if (shownAs) view.shownAs = shownAs;
	if (room.storytellerBuiltAt) view.storytellerBuiltAt = room.storytellerBuiltAt;
	if (room.ended && room.ended.gameId === room.gameId) {
		const { gameId: _game, ...ended } = room.ended;
		void _game;
		view.ended = ended;
		view.endedGameId = room.ended.gameId;
		const mine = room.feedback?.find((f) => f.memberId === memberId);
		if (mine) view.feedback = mine.feedback;
	}
	if (room.choosing) view.choosing = true;
	if (room.seatingOpen) view.seatingOpen = true;
	if (room.art) view.art = room.art;
	if (room.soundPacks) view.soundPacks = room.soundPacks;
	if (room.needs) view.needs = room.needs;
	if (grimViewersOf(room).includes(memberId)) view.grimView = true;
	if (room.countOff) view.countOff = countOffView(room, present, memberId);
	const nominationVote = nominationVoteView(room, me.seatId);
	if (nominationVote) view.nominationVote = nominationVote;
	const nominate = nominationsFor(room, me.seatId);
	if (nominate) view.nominate = nominate;
	if (nominate && room.nominating?.closed === true && !room.ended) view.nominationsClosed = true;
	const party = partyPlayerView(room, memberId, Date.now(), present);
	if (party) view.party = party;
	const lobby = lobbyView(room, present, memberId);
	if (lobby) view.lobby = lobby;
	const travellers = travellerPickPlayerView(room, memberId, present);
	if (travellers) view.travellerPick = travellers;
	const nightInfo = nightInfoPlayerView(room, memberId);
	if (nightInfo) view.nightInfo = nightInfo;
	const standIn = standInView(room, memberId, Date.now());
	if (standIn) view.standIn = standIn;
	const role = memberRole(room, memberId);
	if (role) view.role = role;
	const roleUntil = memberRoleUntil(room, memberId);
	if (roleUntil !== undefined) view.roleUntil = roleUntil;
	if (room.scriptVote) {
		const { voteId, kind, subject, options, ballots, endsAt } = room.scriptVote;
		view.scriptVote = { voteId, kind, options, ...(subject ? { subject } : {}) };
		if (endsAt !== undefined) view.scriptVote.endsAt = endsAt;
		if (ballots[memberId]) view.scriptVote.choices = ballots[memberId];
		if (room.scriptVote.showTally) {
			const { points, out, winner, rounds, voted, members, people } = scriptVoteCount(
				room,
				present
			);
			view.scriptVote.tally = {
				points,
				voted,
				members,
				...(out ? { out } : {}),
				...(winner ? { winner } : {}),
				...(rounds ? { rounds } : {}),
				...(people ? { people } : {})
			};
		}
	}
	const pictures = seatPictures(room.members);
	if (Object.keys(pictures).length) view.pictures = pictures;
	const profiles = seatWords(room.members);
	if (Object.keys(profiles).length) view.profiles = profiles;
	const flags = tableFlags(room, me);
	if (flags) view.flags = flags;
	const stats = statsOfMember(room, me);
	if (stats) view.stats = stats;
	if (mayMessage(room, me)) view.inbox = true;
	if (room.storytellerTwoWay) {
		view.twoWay = true;
		const chat = ownChat(room, memberId);
		if (chat.length) view.messages = chat;
	}
	if (room.vote && isSpectator(me)) {
		const choice = room.vote.votes[memberId];
		view.vote = { voteId: room.vote.voteId, options: room.vote.options };
		if (room.vote.ability) view.vote.ability = room.vote.ability;
		if (choice !== undefined) view.vote.choice = choice;
	}
	return view;
}

/** What a Public Town display sees: the public table alone (`TownView`). */
export function townView(room: RoomState): TownView {
	const view: TownView = { type: 'town-view' };
	if (room.public) view.public = room.public;
	if (room.soundPacks) view.soundPacks = room.soundPacks;
	if (room.gameId) view.gameId = room.gameId;
	if (room.ended && room.ended.gameId === room.gameId) {
		const { gameId: _game, ...ended } = room.ended;
		void _game;
		view.ended = ended;
	}
	const pictures = seatPictures(room.members);
	if (Object.keys(pictures).length) view.pictures = pictures;
	const profiles = seatWords(room.members);
	if (Object.keys(profiles).length) view.profiles = profiles;
	const nominationVote = nominationVoteView(room);
	if (nominationVote) view.nominationVote = nominationVote;
	return view;
}

function cleanName(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const name = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYER_NAME_LENGTH);
	return name || null;
}

function seatExists(room: RoomState, seatId: SeatId): boolean {
	return room.public?.seats.some((s) => s.seatId === seatId) ?? false;
}

/**
 * A player's name, set straight away: players no longer wait for approval (Trevor, 2026-10-26:
 * "we don't approve anymore"); the Storyteller seats them. Invalid names change nothing.
 */
export function setName(room: RoomState, memberId: string, raw: { name: unknown }): RoomState {
	const name = cleanName(raw.name);
	const member = room.members.find((m) => m.memberId === memberId);
	if (!name || !member) return room;
	if (member.name === name) return room;
	return setMember(room, memberId, { name });
}

/** The Storyteller seats a named member, moving anyone else out of that seat. */
export function seat(room: RoomState, memberId: string, seatId: unknown): RoomState {
	const member = room.members.find((m) => m.memberId === memberId);
	if (!member?.name || typeof seatId !== 'string' || !seatExists(room, seatId as SeatId)) {
		return room;
	}
	if (member.seatId === seatId) return room;
	return setMember(seatTaken(room, seatId as SeatId), memberId, { seatId: seatId as SeatId });
}

function setMember(room: RoomState, memberId: string, change: Partial<RoomMember>): RoomState {
	return {
		...room,
		members: room.members.map((m) => {
			if (m.memberId !== memberId) {
				// One phone per seat: taking a seat moves anyone else out of it.
				return change.seatId && m.seatId === change.seatId
					? { memberId: m.memberId, ...nameOf(m), ...lookOf(m), ...gameOf(m) }
					: m;
			}
			const updated: RoomMember = { ...m, ...change };
			if (change.seatId === undefined && 'seatId' in change) delete updated.seatId;
			return updated;
		})
	};
}

function nameOf(m: RoomMember): Pick<RoomMember, 'name'> {
	return m.name === undefined ? {} : { name: m.name };
}

function gameOf(m: RoomMember): Pick<RoomMember, 'game'> {
	return m.game === undefined ? {} : { game: m.game };
}

export function unseat(room: RoomState, memberId: string): RoomState {
	return setMember(room, memberId, { seatId: undefined });
}

/**
 * New public state from the Storyteller. Seats that no longer exist lose their phone; a
 * different game clears every seat, every seat request and any open vote, but names stay.
 * The phones connected now (`present`) become part of a different game; with no game on the
 * table, so does every phone that joined since the last one (`betweenGames`).
 */
export function publish(
	room: RoomState,
	gameId: string,
	state: PublicGameState,
	present?: ReadonlySet<string>
): RoomState {
	const newGame = room.gameId !== undefined && room.gameId !== gameId;
	const joins = (m: RoomMember) =>
		room.gameId !== gameId &&
		((room.gameId === undefined && m.game === undefined) || !!present?.has(m.memberId));
	const seats = new Set(state.seats.map((s) => s.seatId));
	const keep = (seatId?: SeatId) => !newGame && seatId !== undefined && seats.has(seatId);
	// A vote, and the game being over, belong to their game.
	const base = newGame
		? setSeatingOpen(
				withoutRemoved(
					withoutMessages(
						withoutPictureVerdicts(
							closeScriptVote(setChoosing(withoutEnded(closeVote(room)), false))
						)
					)
				),
				false
			)
		: room;
	// A game the room wasn't on takes the lobby's people to it (room-lobby.ts).
	const next = keepGuessesOf(newGame ? closeTravellerPick(endCountOff(base)) : base, gameId);
	return keepNominationVote({
		...(room.gameId !== gameId ? closeLobby(next) : next),
		gameId,
		public: state,
		members: room.members.map((m) => {
			const kept: RoomMember =
				keep(m.seatId) || m.seatId === undefined
					? m
					: { memberId: m.memberId, ...nameOf(m), ...lookOf(m), ...gameOf(m) };
			return joins(m) ? { ...kept, game: gameId } : kept;
		})
	});
}

/** The Storyteller's `publish`: the table, and whom players may nominate from their phones. */
export function publishTable(
	room: RoomState,
	{
		gameId,
		state,
		nominating,
		flags,
		nameColour,
		stats
	}: Extract<ClientMessage, { type: 'publish' }>,
	present: ReadonlySet<string>
): RoomState {
	const named = { ...state, seats: withoutStoppedNames(state.seats) };
	const table = withSeatStats(keepNightInfo(publish(room, gameId, named, present)), stats);
	const shown = withStorytellerNameColour(withStorytellerFlags(table, flags), nameColour);
	const { nominating: _was, ...next } = shown;
	void _was;
	return nominating ? { ...next, nominating } : next;
}

/**
 * Opens a spectators' vote, replacing any open one. Options must be seats at the table, each
 * once; a vote with none is not opened. `ability` (optional, added later) says what it is for.
 */
export function openVote(
	room: RoomState,
	voteId: unknown,
	options: unknown,
	ability?: unknown
): RoomState {
	if (typeof voteId !== 'string' || !voteId || !Array.isArray(options)) return room;
	const seats = [
		...new Set(
			options.filter((o): o is SeatId => typeof o === 'string' && seatExists(room, o as SeatId))
		)
	].slice(0, MAX_VOTE_OPTIONS);
	if (seats.length === 0) return room;
	const text = typeof ability === 'string' ? ability.trim().slice(0, MAX_VOTE_ABILITY) : '';
	return {
		...room,
		vote: { voteId, options: seats, votes: {}, ...(text ? { ability: text } : {}) }
	};
}

export function closeVote(room: RoomState): RoomState {
	if (!room.vote) return room;
	const { vote: _closed, ...rest } = room;
	void _closed;
	return rest;
}

/** A spectator's vote in the open vote; anything else (a seated player, a stale vote) is ignored. */
export function castVote(
	room: RoomState,
	memberId: string,
	voteId: unknown,
	choice: unknown
): RoomState {
	const vote = room.vote;
	const member = room.members.find((m) => m.memberId === memberId);
	if (!vote || !member || !isSpectator(member) || voteId !== vote.voteId) return room;
	if (typeof choice !== 'string' || !vote.options.includes(choice as SeatId)) return room;
	return { ...room, vote: { ...vote, votes: { ...vote.votes, [memberId]: choice as SeatId } } };
}

/**
 * The current game is over. A game-over for another game (one the room has moved on from)
 * is ignored, and so are a winner that can't be an alignment, a reason too long to be one and a
 * result that isn't a recap id. The Storyteller's device sends it again once the result is
 * shared, and again after a reconnect.
 */
export function gameOver(
	room: RoomState,
	gameId: unknown,
	winner?: unknown,
	reason?: unknown,
	result?: unknown
): RoomState {
	if (typeof gameId !== 'string' || gameId !== room.gameId) return room;
	const ended: GameOver = { gameId };
	if (isAlignmentId(winner)) {
		ended.winner = winner;
		if (typeof reason === 'string' && reason && reason.length <= MAX_END_REASON) {
			ended.reason = reason;
		}
	}
	if (typeof result === 'string' && RESULT_ID.test(result)) ended.result = result;
	return closeNominationVote({ ...room, ended });
}

/** Whether the finished grimoire of `gameId` may go to the players: only once it is over. */
export function canReveal(room: RoomState, gameId: unknown): boolean {
	return typeof gameId === 'string' && room.gameId === gameId && room.ended?.gameId === gameId;
}

/** The game `gameId` runs again; nothing changes if it was not the one that ended. */
export function reopenGame(room: RoomState, gameId: unknown): RoomState {
	return room.ended?.gameId === gameId ? withoutEnded(room) : room;
}

function withoutEnded(room: RoomState): RoomState {
	if (!room.ended) return room;
	const { ended: _over, feedback: _feedback, ...rest } = room;
	void _over;
	void _feedback;
	return rest;
}

/** The Storyteller is choosing the next script, or has stopped; anything else is ignored. */
export function setChoosing(room: RoomState, on: unknown): RoomState {
	if (on === true) return room.choosing ? room : { ...room, choosing: true };
	if (on !== false || !room.choosing) return room;
	const { choosing: _off, ...rest } = room;
	void _off;
	return rest;
}

/** Parses a socket message; anything malformed is `null` and ignored. */
/** Public state is small; only the Storyteller sends more (own characters, view-only grim). */
const MAX_MESSAGE_BYTES = 64 * 1024;

/** The Storyteller's messages that may carry a whole grimoire. */
const GRIMOIRE_MESSAGES = ['grimoire', 'grim-view', 'reveal', 'night-info'];

/**
 * Whether the room takes a message of `length` from this device: a phone's are small but for
 * its answer in a call (`FULL_OFFER`), and only the Storyteller's grimoire may pass a script's
 * limit.
 */
export function messageFits(length: number, type: string, host: boolean): boolean {
	if (type === 'voice-answer') return length <= MAX_SCRIPT_BYTES;
	if (!host) return length <= MAX_MESSAGE_BYTES;
	return length <= MAX_SCRIPT_BYTES || GRIMOIRE_MESSAGES.includes(type);
}

export function parseClientMessage(raw: string): ClientMessage | null {
	let message: unknown;
	try {
		message = JSON.parse(raw);
	} catch {
		return null;
	}
	if (typeof message !== 'object' || message === null) return null;
	const type = (message as { type?: unknown }).type;
	return typeof type === 'string' ? (message as ClientMessage) : null;
}
