/**
 * The messages devices and the live room exchange (room.ts): what each device sends, and the
 * views the room sends back. Shared by the Worker and the app so both sides agree.
 */
import type { StorytellersView } from './room-storytellers.ts';
import type { SharedGameMessage, StorytellersMessage } from './shared-game.ts';
import type { GameTownsMessage, GameTownsNews, TownPlace } from './room-game-towns.ts';
import type { MoveAsked } from './room-move.ts';
import type { Maintenance } from '../maintenance/maintenance.ts';
import type { Alignment, Script } from '#lib/core/data/index.ts';
import type { RoomScriptFile } from './own-files.ts';
import type { GameFeedback } from '#lib/core/feedback/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { ProfileDetail, ProfileWords, ShownAchievement } from '#lib/core/profile/index.ts';
import type { MarkAsked } from '#lib/core/profile/plan-mark.ts';
import type { PublicGameState } from './public-projection.ts';
import type { SharedGrimoire } from './shared-grimoire.ts';
import type { SoundOutput } from '#lib/core/sound/soundboard.ts';
import type { SoundFor, TownSoundCommand } from './room-sound.ts';
import type { FeedbackView } from './room-feedback.ts';
import type { Guess, GuessResult } from './room-guesses.ts';
import type { StandInView } from './room-stand-in.ts';
import type { FollowShare, Span } from './room-follow.ts';
import type { FollowedNotes } from './follow-notes.ts';
import type { SlowGame } from './slow-game.ts';
import type { PlanMessage } from './slow-plans.ts';
import type { SlowStage } from './slow-stage.ts';
import type { SlowVotes, SlowVotesView } from './slow-votes.ts';
import type {
	ScriptVoteKind,
	ScriptVoteOption,
	StoredVoteSubject,
	ScriptVoteTally
} from './script-vote.ts';
import type { SeatRole } from './room-roles.ts';
import type { SeatPresence } from './seat-presence.ts';
import type { PictureReportView } from './room-pictures.ts';
import type { PlayerMessage } from './room-messages.ts';
import type { Reaction } from './room-chat.ts';
import type { GameOver, RoomMember } from './room.ts';
import type { TransferDetails, TransferStatus } from './room-transfer.ts';
import type { PushAddress } from './web-push.ts';
import type { TownsView } from './room-towns.ts';
import type { PublicListing } from './public-games.ts';
import type { RemovedMember } from './room-removed.ts';
import type { SitWish } from './room-seating-open.ts';
import type { RoomArt } from './room-art.ts';
import type { RoomSoundPack } from './room-sound-packs.ts';
import type { TableFlags } from './room-flags.ts';
import type { TableMarks } from './room-marks.ts';
import type { SeatStats } from './room-stats.ts';
import type { StatValues } from '#lib/core/model/player-stats.ts';
import type { ShownFlags } from '#lib/core/profile/flags.ts';
import type { RoomNeed } from './room-needs.ts';
import type { CountOffView } from './room-count-off.ts';
import type {
	NominationOffer,
	NominationOutcome,
	NominationVoteHostView,
	NominationVoteView,
	VoteCounting,
	VoteWorths
} from './room-nomination-vote.ts';
import type { PartyHostView, PartyMessage, PartyPlayerView } from './room-party.ts';
import type {
	TableMessage,
	TableScriptFeed,
	TableScriptMessage,
	TableServerMessage
} from './room-table.ts';
import type { LobbyHostMessage, LobbyPlayerMessage, LobbyView } from './room-lobby.ts';
import type { WaitingHostMessage, WaitingHostView, WaitingView } from './room-waiting.ts';
import type { CharacterId } from '#lib/core/data/index.ts';
import type {
	NightGrimoireView,
	NightInfoHostMessage,
	NightInfoPlayerMessage,
	NightInfoStatus,
	NightInfoView
} from './room-night-info.ts';
import type { WordStopped } from './room-words.ts';
import type { TravellerPickHostView, TravellerPickPlayerView } from './room-traveller-pick.ts';

export type ClientMessage =
	/**
	 * First message on every socket. Keys never go in the URL. `protocol` is missing from
	 * apps built before it existed, which speak protocol 1.
	 */
	| {
			type: 'hello';
			/**
			 * `town`: a Public Town display (`TownView`); its key names it in the Storyteller's
			 * Players (room-towns.ts), and it sends nothing but how it draws the board.
			 * `claim`: a device taking the room over (room-transfer.ts); its key is its new host key.
			 * `stream`: the page a game is streamed through (core/stream); its key is its link's secret.
			 */
			role: 'host' | 'player' | 'town' | 'claim' | 'stream';
			key: string;
			protocol?: number;
			/**
			 * When this app's build was made (ISO). The Storyteller's is passed on to phones, and
			 * the newest phone's to the Storyteller.
			 */
			builtAt?: string;
			/** From the Storyteller: its app shows players' messages (room-messages.ts). */
			inbox?: boolean;
			/** From a Public Town: it draws the board in the Storyteller's shape (`town-shape`). */
			shape?: boolean;
			/**
			 * From a player new to a listed room: the time of the listing's rules it accepted
			 * (core/join-rules); turned away with `rules` when they aren't the rules now.
			 */
			rules?: number;
			/**
			 * From a player new to a listed room tagged Recorded or streamed: it agreed to being
			 * recorded (public-games.ts `asksRecordingConsent`); turned away with `recorded` if not.
			 */
			recorded?: true;
			/** From a player new to a slow game: what it was told of it (slow-game.ts `SlowTerms`). */
			slow?: true;
			standIn?: true;
			/** From a phone in the room handed to it (`open-transfer`'s `to`): its key as a player. */
			member?: string;
			/**
			 * From a player or Public Town on the device that runs the room: its host key, so the
			 * Storyteller's own screens never wait in the waiting room (room-waiting.ts).
			 */
			host?: string;
			/**
			 * From the Storyteller or a player: which browser or app this is, as only one of them has
			 * someone's place in the room once they moved (room-move.ts).
			 */
			place?: string;
			game?: string; // From the Storyteller: the one it has open, of several towns' games.
	  }
	/** From the side someone is leaving for our app or their browser (room-move.ts). */
	| { type: 'move-offer'; ticket: string }
	/** From a Public Town: it now draws the board in the Storyteller's shape, or fills its screen. */
	| { type: 'town-shape'; on: boolean }
	/**
	 * From the Storyteller: their game in Public games (public-games.ts), or off the list with
	 * `null`. Only a signed-in Storyteller can list a game.
	 */
	| { type: 'listing'; listing: PublicListing | null }
	// From a player.
	/** The player's name (the Storyteller seats them); older apps also send a seat, ignored. */
	| { type: 'request'; name: string; seatId?: SeatId }
	| { type: 'leave-seat' }
	/** The phone leaves the room for good (room-removed.ts `leaveRoom`); its code joins again. */
	| { type: 'leave' }
	/** The player's avatar, frame and uploaded picture (plan R6); a missing one clears it. */
	| {
			type: 'look';
			avatar?: string;
			frame?: string;
			picture?: string;
			flags?: ShownFlags;
			/** The colour of their name where people talk (core/profile/name-colour.ts). */
			nameColour?: string;
			/** Asks for their mark to be shown (room-marks.ts). */
			showMark?: MarkAsked | false;
			pronouns?: string;
			tagline?: string;
			details?: ProfileDetail[];
			achievements?: ShownAchievement[];
	  }
	/** Reports the picture on another player's seat to the Storyteller (2026-10-27). */
	| { type: 'report-picture'; seatId: SeatId }
	/** The same for a laurel with a drawn shape (plan M245). */
	| { type: 'report-laurel'; seatId: SeatId }
	/** To the Storyteller (2026-10-27); `replyTo` answers a line of their chat (two-way). */
	| { type: 'message'; text: string; consult?: boolean; replyTo?: string }
	/** Changes this side's own line `id` of the Storyteller chat (storyteller-chat.ts). */
	| { type: 'message-edit'; id: string; text: string }
	/** Adds (`on`) or takes back a reaction to line `id` of the Storyteller chat (two-way). */
	| { type: 'message-react'; id: string; emoji: Reaction; on: boolean }
	/** Pins (`on`) or unpins a message in it. */
	| { type: 'message-pin'; id: string; on: boolean }
	/** Its own message, gone for the other side too: in a slow game (slow-chat.ts). */
	| { type: 'message-delete'; id: string }
	/** A spectator's choice in the open vote; a new choice replaces the last. */
	| { type: 'vote'; voteId: string; choice: SeatId }
	/** Feedback on the ended game `gameId`; a new one replaces the member's last. */
	| { type: 'feedback'; gameId: string; feedback: GameFeedback }
	/** A spectator's guess at who is evil, for the night or day it is now (room-guesses.ts). */
	| { type: 'guess'; gameId: string; picks: SeatId[]; lead?: SeatId }
	/** A spectator follows the player in this seat, or with no seat stops (room-follow.ts). */
	| { type: 'follow'; seatId?: SeatId }
	/** A seated player lets spectators follow them, or no longer does. */
	| { type: 'followers'; on: boolean }
	/** That player chooses whether their followers get one part of theirs (`FollowShare`). */
	| { type: 'follower-share'; what: FollowShare; on: boolean }
	/** Their notes and guesses, for the followers who get them (follow-notes.ts). */
	| { type: 'follow-notes'; notes: FollowedNotes }
	/** A follower's device asks for those, as the room keeps none. */
	| { type: 'follow-notes-wanted' }
	/** That player sends one follower away, by member id. */
	| { type: 'follower-stop'; memberId: string }
	/** The Storyteller is away: this person offers to run the game, or no longer does. */
	| { type: 'stand-in'; on: boolean }
	/** A player agrees to the one of this name running it, or no longer does (room-stand-in.ts). */
	| { type: 'stand-in-agree'; to: string; on: boolean }
	/**
	 * A player's ballot in the script vote; a new one replaces the last, and an empty one
	 * withdraws it (Trevor, 2026-10-26).
	 */
	| { type: 'script-ballot'; voteId: string; choices: string[] }
	| { type: 'role-seen' } // The player held their character to see it (2026-10-26).
	/** Seating open (plan J38): the player dropped their disc on this seat to take its place. */
	| { type: 'sit'; onto: SeatId }
	/** Older apps: the player dropped their disc just after this seat. */
	| { type: 'sit'; after: SeatId }
	/**
	 * Seating open: the player dropped their disc in a space, to move their seat there (Trevor,
	 * 2026-10-31: players move where seats are, to match the room), in % of the Storyteller's
	 * board as its seat layout keeps placed seats.
	 */
	| { type: 'sit'; place: { x: number; y: number } }
	/** Seating locked: a player with no seat tapped this open one to sit in it. */
	| { type: 'claim-seat'; seatId: SeatId }
	/**
	 * Count off (plan J40): the number this player counted to, or `null` to let theirs go.
	 * `free`: only if no one holds it yet, as this phone saw it.
	 */
	| { type: 'count'; number: number | null; free?: true }
	/** This player's own hand in the open vote on a nomination (room-nomination-vote.ts). */
	| { type: 'raise-hand'; voteId: string; up: boolean }
	/** This player nominates `nominee`, in a game whose players do (room-nomination-vote.ts). */
	| { type: 'nominate'; voteId: string; nominee: SeatId }
	/** What this player of a slow game plans ahead (slow-plans.ts). */
	| PlanMessage
	/** A party game (room-party.ts): the host's lobby, start and close; anyone's moves. */
	| PartyMessage
	/** The open table (room-table.ts), from anyone at it. */
	| TableMessage
	/** That table's own scripts, from the device that runs the room. */
	| TableScriptMessage
	/** The room before a game (room-lobby.ts): its host's, then a phone's. */
	| LobbyHostMessage
	| LobbyPlayerMessage
	/** The Storyteller's waiting room (room-waiting.ts). */
	| WaitingHostMessage
	/** Travellers choose (room-traveller-pick.ts): hold one, `null` to let it go, then confirm. */
	| { type: 'hold-traveller'; pickId: string; characterId: CharacterId | null }
	| { type: 'confirm-traveller'; pickId: string }
	/** What the Storyteller gives one player (room-night-info.ts): to their device, and back. */
	| NightInfoHostMessage
	| NightInfoPlayerMessage
	/**
	 * Back to town reaches this phone while it is locked or the app is closed (plan U12), at this
	 * push address; none turns that off. `slow`: for a slow game's news instead (slow-news.ts),
	 * from the Storyteller's device too.
	 */
	| { type: 'push'; address?: PushAddress; slow?: true }
	/** The app is (or no longer is) on this device's screen, so nothing is pushed too. */
	| { type: 'showing'; on: boolean }
	// From the Storyteller.
	| {
			type: 'publish';
			gameId: string;
			state: PublicGameState;
			nominating?: NominationOffer;
			/** The Storyteller's own flags, for the seated players alone (room-flags.ts). */
			flags?: ShownFlags;
			/** The colour of the Storyteller's name where people talk. */
			nameColour?: string;
			/** Asks for the Storyteller's mark to be shown (room-marks.ts). */
			showMark?: MarkAsked | false;
			/** Each seat's stats that only its own player is told (room-stats.ts). */
			stats?: SeatStats;
	  }
	/**
	 * The game's script, sent apart from `publish` and only when it changes: phones keep it as
	 * their current script, so players can read it before seats are assigned.
	 */
	| { type: 'script'; script: Script }
	| { type: 'unseat'; memberId: string }
	/** Removes a phone from the room for this game, or lets it back in (plan J37). */
	| { type: 'remove'; memberId: string }
	| { type: 'let-back-in'; memberId: string }
	/** Lets phones move their own seat, or locks seating (plan J38). */
	| { type: 'seating'; open: boolean }
	/** Starts a count off (plan J40), with who is 1 when it is known already. */
	| { type: 'count-off'; first?: { memberId: string } | { name: string } }
	| { type: 'end-count-off' } // Done (once the board has the order) or Cancel.
	/** Travellers choose on their phones: the Travellers allowed and the seats choosing. */
	| {
			type: 'open-traveller-pick';
			gameId: string;
			pickId: string;
			options: CharacterId[];
			seats: SeatId[];
	  }
	| { type: 'close-traveller-pick' }
	/** Confirms a Traveller for a seat (a player without a phone), or `null` lets its hold go. */
	| { type: 'traveller-for'; seatId: SeatId; characterId: CharacterId | null }
	/** Gives a number to a phone in the room, or names it for a player without one; neither clears it. */
	| { type: 'name-count'; number: number; name?: string; memberId?: string }
	/** Puts a named member in a seat (players join without approval, Trevor 2026-10-26). */
	| { type: 'seat'; memberId: string; seatId: SeatId }
	| { type: 'open-vote'; voteId: string; options: SeatId[]; ability?: string }
	| { type: 'close-vote' }
	/**
	 * Opens the vote on a nomination (room-nomination-vote.ts): the seats in the order they are
	 * counted, those with no vote to give, and whether the tally is kept secret.
	 */
	| {
			type: 'open-nomination-vote';
			voteId: string;
			nominator?: SeatId;
			nominee: SeatId;
			counting: VoteCounting;
			order: SeatId[];
			barred?: SeatId[];
			needed?: number;
			secret?: boolean;
			worth?: VoteWorths;
	  }
	/** On from the accusation to the defence, when they are heard apart (nomination-talk.ts). */
	| { type: 'nomination-defence'; voteId: string }
	/** How many seats of that order the count has reached. */
	| { type: 'move-nomination-vote'; voteId: string; counted: number }
	/** Raises or lowers a hand for a player, such as one with no phone. */
	| { type: 'nomination-hand'; voteId: string; seatId: SeatId; up: boolean }
	/** What came of it, once the votes are recorded, for every device to say. */
	| { type: 'nomination-outcome'; voteId: string; outcome: NominationOutcome }
	/** Closes that vote, or whichever is open. */
	| { type: 'close-nomination-vote'; voteId?: string }
	/** Gives exactly these members Grim view (Trevor, 2026-11-16: a switch per person). */
	| { type: 'grim-viewers'; members: string[] }
	/** The whole grimoire, for admins watching from Live games and a transfer bringing it. */
	| { type: 'grimoire'; grimoire: SharedGrimoire }
	/**
	 * The grimoire for whoever the players choose while the Storyteller is away (room-stand-in.ts):
	 * kept and shown to nobody. In a game played in an evening, without the Storyteller's notes.
	 */
	| { type: 'stand-in-grimoire'; grimoire: SharedGrimoire }
	/** The grimoire as the members with Grim view get it: what the Storyteller chose to share. */
	| { type: 'grim-view'; grimoire: SharedGrimoire }
	/** The game `gameId` is over (protocol 2). */
	| { type: 'game-over'; gameId: string; winner?: Alignment; reason?: string; result?: string }
	/**
	 * The finished grimoire for every player (Share grim, Trevor 2026-10-20, plan R5): only
	 * once the game `gameId` is over, and kept until it is reopened or a new game starts.
	 */
	| { type: 'reveal'; gameId: string; grimoire: SharedGrimoire }
	/** Takes the finished grimoire of `gameId` back off the phones (Trevor, 2026-11-16, B). */
	| { type: 'unreveal'; gameId: string }
	/** The Storyteller reopened the game `gameId`: it runs again (protocol 2). */
	| { type: 'reopen-game'; gameId: string }
	/** The Storyteller is (or no longer is) choosing the next script. */
	| { type: 'choosing'; on: boolean }
	/** Opens a vote on the next script, replacing any open one. */
	| {
			type: 'open-script-vote';
			voteId: string;
			kind: ScriptVoteKind;
			options: ScriptVoteOption[];
			/** A time limit in minutes (one of SCRIPT_VOTE_MINUTES); older apps send none. */
			minutes?: number;
			/** A vote on the game mode or the special rules; a script vote when absent. */
			subject?: StoredVoteSubject;
			/** Players see the count too (Trevor, 2026-10-26). */
			showTally?: boolean;
	  }
	/** Shows players the count, or hides it, while the vote is open. */
	| { type: 'script-vote-tally'; show: boolean }
	/** Ends the vote at once (Trevor, 2026-10-30: "No 15 second delay"). */
	| { type: 'end-script-vote' }
	| { type: 'close-script-vote' }
	/** Each seat's own character while players may see them; `show: false` takes them back. */
	| {
			type: 'roles';
			gameId: string;
			show: boolean;
			roles?: Record<SeatId, SeatRole>;
			/** Seats whose player may see theirs while `show` is off (room-roles.ts). */
			open?: SeatId[];
			/** When `show` turns itself off (epoch ms, the Storyteller's clock), for phones' countdown. */
			until?: number;
	  }
	/**
	 * Calls every player back to town: their phones sound and vibrate (plan U2). `sound` is the
	 * Storyteller's pick (Trevor, 2026-11-06); without one each phone plays its own.
	 */
	| { type: 'call-town'; sound?: string }
	/** Names a Public Town display, or gives it back its number with a blank name (room-towns.ts). */
	| { type: 'rename-town'; id: string; name: string }
	/** Closes a Public Town display and forgets it; its link joins it again as a new one. */
	| { type: 'remove-town'; id: string }
	/**
	 * Soundboard sounds for the room's devices to play (plan U10): `to` names them, and older
	 * apps, which send none, reach the Public Town alone.
	 */
	| ({ type: 'town-sound'; to?: SoundOutput } & SoundFor & TownSoundCommand)
	/** Lets a reported picture or laurel stand, or takes that player's away for this game. */
	| { type: 'judge-picture'; hash: string; allow: boolean }
	| { type: 'read-messages'; ids: string[] } // The Storyteller opened these messages.
	/** The Storyteller writes in `memberId`'s chat (two-way only). */
	| { type: 'storyteller-message'; memberId: string; text: string; replyTo?: string }
	/** Whether the Storyteller chat goes both ways now, as the game says (storyteller-chat.ts). */
	| { type: 'storyteller-two-way'; on: boolean }
	/** Lets spectators message the Storyteller, or stops them (Trevor, 2026-11-03). */
	| { type: 'spectator-messages'; allow: boolean }
	/** Lets spectators join, or keeps new ones out (room-spectators.ts, Trevor 2026-12-23). */
	| { type: 'spectators'; allow: boolean }
	/** Lets spectators follow a player who agrees, in this game (room-follow.ts). */
	| { type: 'following'; allow: boolean }
	// The character art pack offered to phones (room-art.ts), or null for none.
	| { type: 'art'; art: RoomArt | null }
	// The sound packs the game's moments play (room-sound-packs.ts), uploaded; empty for none.
	| { type: 'sound-packs'; packs: RoomSoundPack[] }
	// The Workshop items the game uses (room-needs.ts); empty for none.
	| { type: 'needs'; needs: RoomNeed[] }
	/**
	 * Opens a room transfer with this code's hash, or changes whether it brings the game. `to`
	 * hands it to someone in the room, by member id: their phone is told as a friend's is.
	 */
	| { type: 'open-transfer'; codeHash: string; bringGame: boolean; to?: string; together?: boolean }
	| { type: 'close-transfer' }
	/** Allows, or turns down, the device asking to take over (`HostView.transfer.asking`). */
	| { type: 'answer-transfer'; allow: boolean }
	| StorytellersMessage
	| GameTownsMessage
	/**
	 * Hands the open transfer to a friend in the room, by account (plan F14): their phone is
	 * told (`transfer-offer`), or this device hears `transfer-offer-refused`.
	 */
	| { type: 'offer-transfer'; to: string }
	// From a device taking the room over (hello role `claim`).
	/**
	 * Is this the transfer code? Answered with `transfer` or `transfer-refused`. `offer`, with no
	 * code: was the transfer handed to this device's signed-in account (plan F14), or to it?
	 */
	| { type: 'check-transfer'; code?: string; offer?: true }
	/**
	 * Asks to take the room with this transfer code, under this Profile name: the Storyteller's
	 * device allows it (`transferred`) or turns it down (`transfer-denied`). `offer`, with no
	 * code: takes the room handed to this account, which the Storyteller already chose.
	 */
	| { type: 'take-room'; code?: string; offer?: true; name?: string }
	/** A slow game's day or night ends at `endsAt` (epoch ms) instead; now, when that is past. */
	| { type: 'stage-ends'; endsAt: number }
	/** The Storyteller's device recorded the votes of the slow game's day that is over. */
	| { type: 'slow-votes-recorded' }
	| { type: 'close' };

/** What the Storyteller's device sees. */
export interface HostView {
	type: 'host-view';
	/** A name another phone at this game already has comes numbered (room-names.ts). */
	members: RoomMember[];
	/** Members whose name another phone at this game also gave, numbered or not (room-names.ts). */
	sameName?: string[];
	/** The open vote's count of spectators' choices; absent when no vote is open. */
	vote?: VoteTally;
	/** Players' feedback on the ended game, once any has come. */
	feedback?: FeedbackView[];
	/** The ended game that feedback is on, so the device saves it with that game. */
	feedbackGameId?: string;
	stage?: SlowStage; // A slow game's day or night, on the room's clock (slow-stage.ts).
	slowVotes?: SlowVotes; // Its votes, open all day (slow-votes.ts).
	guessed?: GuessResult[]; // What spectators guessed, once the game is over (room-guesses.ts).
	guessedGameId?: string; // The ended game those guesses are on.
	/** The script vote's count, while one is open. */
	scriptVote?: ScriptVoteTally;
	/**
	 * The members whose phone is connected now. A room keeps every phone that ever joined it,
	 * so lists and counts use this to leave out phones from earlier games (2026-10-25).
	 */
	present?: string[];
	/**
	 * Members whose phone is not connected now but was during this game: a screen turned off or
	 * the app in the background (bug report #3, 2026-10-27). Name lists keep them.
	 */
	away?: string[];
	rolesSeen?: SeatId[]; // Seats whose player has seen the character they have now.
	pictureReports?: PictureReportView[]; // Pictures other phones reported, for a verdict.
	messages?: PlayerMessage[]; // Players' messages this game, oldest first.
	spectatorsMuted?: true; // Spectators may not message the Storyteller (room-messages.ts).
	noSpectators?: true; // New spectators are kept out (room-spectators.ts).
	followingAllowed?: true; // Spectators may follow a player who agrees (room-follow.ts).
	follows?: FollowSeen[]; // Who followed whom this game, and who does now.
	transfer?: TransferStatus; // The room transfer this device has open.
	removed?: RemovedMember[]; // Phones removed from the room this game (plan J37).
	seatingOpen?: true; // Phones may move their own seat (plan J38).
	countOff?: CountOffView; // The count off, while one is open (plan J40).
	nominationVote?: NominationVoteHostView; // The vote on a nomination, while one is open.
	party?: PartyHostView; // A party game or its lobby, with the lobby's member ids (room-party.ts).
	lobby?: LobbyView; // The room before a game, and its Storyteller (room-lobby.ts).
	travellerPick?: TravellerPickHostView; // Travellers choosing on their phones.
	nightInfo?: NightInfoStatus[]; // What single players were given, and what they answered.
	grimViewers?: string[]; // Members with Grim view.
	/** The newest build a phone joined with: a Storyteller app built earlier looks for it. */
	newestBuiltAt?: string;
}

export interface VoteTally {
	voteId: string;
	options: SeatId[];
	/** Votes per option, every option listed. */
	counts: Record<SeatId, number>;
	/** Spectators who have voted. */
	voted: number;
	/** Spectators in the room (members without a seat). */
	spectators: number;
}

/** What one player's phone sees: the public table, and their own place in it. */
export interface PlayerView {
	type: 'player-view';
	/** The Storytellers who came to a game others ran, who read this player's chat from then on. */
	joinedStorytellers?: { name?: string; at: number }[];
	public?: PublicGameState;
	/**
	 * The game on the table, so a phone keeps its notes and guesses per game, not per room or
	 * script (Trevor, 2026-10-25). Not a secret: phones are sent it with the final grimoire.
	 */
	gameId?: string;
	place?: TownPlace; // Which of the room's towns this phone is in, when there are several.
	me: RoomMember;
	/** Seats someone in the room already sits in. */
	takenSeats: SeatId[];
	/** Which seats' phones are connected or away, and the phones with no seat (the candles). */
	presence?: SeatPresence;
	/** The open vote, shown to spectators only. */
	vote?: { voteId: string; options: SeatId[]; ability?: string; choice?: SeatId };
	/** The game on the table is over, with who won and how. */
	ended?: Omit<GameOver, 'gameId'>;
	/** The feedback this phone sent on the ended game. */
	feedback?: GameFeedback;
	guesses?: Guess[]; // This spectator's own guesses, while it may guess (room-guesses.ts).
	guessed?: GuessResult[]; // Every spectator's, once the game is over.
	/** Who followed whom this game, and who does now (room-follow.ts): everyone is told. */
	follows?: FollowSeen[];
	/** The player this spectator follows, as that player's own device sees the game. */
	following?: FollowedView;
	mayFollow?: SeatId[]; // The seats this spectator may choose to follow.
	followers?: boolean; // This player lets spectators follow them; absent where nobody may.
	followerShares?: FollowShare[]; // What they let those who do have, beside it.
	/** The Storyteller has been away too long (room-stand-in.ts). */
	standIn?: StandInView;
	/**
	 * The game that ended, for the feedback a phone sends on it. It stays while the Storyteller
	 * chooses the next script (Trevor, 2026-12-03: "Storyteller ended game and was picking a new
	 * script but I couldn't rate them"), until the next game starts.
	 */
	endedGameId?: string;
	/** The name the Storyteller sees for this phone while another player has its name. */
	shownAs?: string;
	/** The Storyteller gave this phone Grim view: the whole grimoire comes to it, live. */
	grimView?: true;
	/** When the Storyteller's app was built: a phone built earlier looks for the update. */
	storytellerBuiltAt?: string;
	/** The Storyteller is choosing the next script. */
	choosing?: true;
	/** The script vote, while one is open, with this phone's own ballot. */
	scriptVote?: {
		voteId: string;
		kind: ScriptVoteKind;
		subject?: StoredVoteSubject;
		options: ScriptVoteOption[];
		choices?: string[];
		/** When the time limit runs out (epoch ms, the room's clock). */
		endsAt?: number;
		/** The count, when the Storyteller lets players see it (Trevor, 2026-10-26). */
		tally?: Pick<
			ScriptVoteTally,
			'points' | 'out' | 'winner' | 'rounds' | 'voted' | 'members' | 'people'
		>;
	};
	role?: SeatRole; // This player's own character, while players may see theirs.
	roleUntil?: number; // When players stop seeing theirs (epoch ms), while all of them may.
	pictures?: Partial<Record<SeatId, string>>; // Each seat's player's picture (room-pictures.ts).
	profiles?: Partial<Record<SeatId, ProfileWords>>; // Each seat's player's tag-line and details.
	flags?: TableFlags; // Everyone's flags, for a seated player alone (room-flags.ts).
	marks?: TableMarks; // Their Supporter and Pro marks, for the same people (room-marks.ts).
	stats?: StatValues; // This player's stats that nobody else is told (room-stats.ts).
	inbox?: true; // The Storyteller's app takes messages, so this phone may send one.
	/** The Storyteller chat goes both ways now (storyteller-chat.ts): this phone's own chat. */
	messages?: PlayerMessage[];
	twoWay?: true;
	seatingOpen?: true; // This phone may drag its own disc (plan J38).
	countOff?: CountOffView; // The count off, with this phone's own number marked (plan J40).
	nominationVote?: NominationVoteView; // The vote on a nomination, as this seat may see it.
	slowVotes?: SlowVotesView; // A slow game's votes, open all day (slow-votes.ts).
	nominate?: SeatId[]; // Whom this phone may nominate now, in a game whose players nominate.
	nominationsClosed?: true; // The Storyteller hasn't opened today's nominations yet.
	party?: PartyPlayerView; // A party game: its table, and this phone's own seat only (room-party.ts).
	lobby?: LobbyView; // The room before a game: who is here and its Storyteller (room-lobby.ts).
	travellerPick?: TravellerPickPlayerView; // The Traveller choice, while this seat is choosing.
	nightInfo?: NightInfoView; // What the Storyteller gave this player alone (room-night-info.ts).
	art?: RoomArt; // The Storyteller's character art, offered as a choice (room-art.ts).
	soundPacks?: RoomSoundPack[]; // The packs the Storyteller's sounds come from (room-sound-packs.ts).
	needs?: RoomNeed[]; // The Workshop items the game uses (room-needs.ts).
}

/** One time a spectator followed a player in this game (room-follow.ts), as everyone is told. */
export interface FollowSeen {
	/** Both by member id. */
	follower: string;
	player: string;
	name?: string; // The follower's.
	seatId?: SeatId; // The player's, while they are followed.
	since: number;
	until?: number;
	reads?: Span[]; // When they read the player's private messages.
}

/** A followed player's own part of the game, for their follower to see (room-follow.ts). */
export interface FollowedView extends Pick<
	PlayerView,
	'role' | 'roleUntil' | 'nightInfo' | 'nominationVote' | 'stats' | 'messages'
> {
	memberId: string;
	seatId: SeatId;
	name?: string;
	/** Since when they are followed (epoch ms, the room's clock). */
	since: number;
	shares: FollowShare[]; // What the player lets them have.
}

/**
 * What a Public Town display sees (Trevor, 2026-10-26): a tablet in the middle of the table
 * showing the town as everyone there knows it, and nothing else. It is not a member, so it
 * takes no seat, casts no vote and is in no count; it is sent only what every phone is.
 */
export interface TownView {
	type: 'town-view';
	public?: PublicGameState;
	gameId?: string;
	/** The current game is over, as phones are told, so the finished grimoire can show. */
	ended?: Omit<GameOver, 'gameId'>;
	pictures?: Partial<Record<SeatId, string>>;
	profiles?: Partial<Record<SeatId, ProfileWords>>;
	/** The vote on a nomination, as the whole table sees it. */
	nominationVote?: NominationVoteView;
	soundPacks?: RoomSoundPack[];
	followed?: SeatId[]; // The seats someone follows now (room-follow.ts).
}

/** The game's script, sent to a phone when it joins and whenever the Storyteller changes it. */
export interface ScriptView {
	type: 'script';
	script: Script;
	/** Its file's checksum, and its facts when it holds the Storyteller's own (own-files.ts). */
	file?: RoomScriptFile;
}

/** What a phone with Grim view sees, on joining and on every change. */
export type GrimoireView = { type: 'grimoire'; grimoire: SharedGrimoire };

/** The finished grimoire, sent to every player once the Storyteller shares it (plan R5). */
export interface RevealView {
	type: 'reveal';
	gameId: string;
	grimoire: SharedGrimoire;
}

export type ServerMessage =
	| HostView
	| StorytellersView
	| SharedGameMessage
	| GameTownsNews
	| RevealView
	/** The Storyteller stopped sharing the finished grimoire of `gameId` (Share grim, B). */
	| { type: 'unreveal'; gameId: string }
	| PlayerView
	/** To someone in the waiting room, in place of `player-view` until they are let in. */
	| WaitingView
	/** To the Storyteller's device: its waiting room, after every change. */
	| WaitingHostView
	/** To the Storyteller's device: a `voice-` message of the waiting room's call. */
	| { type: 'waiting-voice'; message: { type: string } }
	| TownView
	| ScriptView
	| GrimoireView
	/** To the one player it was given to: the Grimoire, for a night step that shows it. */
	| NightGrimoireView
	/** To the Storyteller: how many phones with Grim view are connected right now. */
	| { type: 'watchers'; count: number }
	/** To the Storyteller: the room's Public Town displays (room-towns.ts); older apps ignore it. */
	| TownsView
	/**
	 * To the players: the Storyteller calls everyone back to town (plan U2). Sent once, never
	 * kept, so a phone that joins later doesn't sound; older apps ignore it. `sound`, when the
	 * Storyteller picked one, is played in place of the phone's own Back to town sound.
	 */
	| { type: 'call-town'; sound?: string }
	/** To the Public Town or phones: play, stop, pause or resume soundboard sounds (plan U10). */
	| ({ type: 'town-sound' } & TownSoundCommand)
	/**
	 * To every device in the room: an admin is watching it from Live games now, or stopped
	 * (Trevor, 2026-12-22). The board's corner says so; older apps ignore it.
	 */
	| { type: 'admin-watching'; on: boolean }
	/** To every device in the room: maintenance is planned, changed or over; older apps ignore it. */
	| { type: 'maintenance'; maintenance: Maintenance | null }
	/**
	 * To the Storyteller's device: send the whole grimoire while an admin watches from Live
	 * games (plan J31), or stop; older apps ignore it.
	 */
	| { type: 'grimoire-wanted'; on: boolean }
	/** To a spectator: they can't follow the player they chose (worker/room-follow.ts). */
	| { type: 'follow-refused' }
	/** To a follower: the player's notes and guesses as they are now (follow-notes.ts). */
	| { type: 'follow-notes'; notes: FollowedNotes }
	/** To a followed player's device: a follower who gets those has none yet. */
	| { type: 'follow-notes-wanted' }
	/** To a device taking over: the code is right, and this comes with the room. */
	| { type: 'transfer'; details: TransferDetails }
	/** To a device taking over: wrong code, or no transfer open (`triesLeft` 0). */
	| { type: 'transfer-refused'; triesLeft: number }
	/**
	 * To a device taking over: the Storyteller's device turned it down, or the room did, as a game in
	 * Public games is only run by `adults` signed in.
	 */
	| { type: 'transfer-denied'; adults?: true }
	/** To the device that took over: the room is its now, with the game when it came along, `slow` for a slow one. */
	| { type: 'transferred'; grimoire?: SharedGrimoire; slow?: SlowGame }
	/** The same for one that joined the Storytellers: their game comes as it says hello (`shared-game`). */
	| { type: 'transferred'; together: true; grimoire?: undefined; slow?: undefined }
	/**
	 * To the Storyteller's old device: another device took the room over. `lobby`: someone in the
	 * room became its Storyteller, so this device stays in it as one of its people.
	 */
	| { type: 'handed-over'; lobby?: true }
	/** To the side someone is leaving for our app or their browser (room-move.ts). */
	| MoveAsked
	/** To the phone that asked to become the Storyteller: the room is its now, or it is not. */
	| { type: 'lobby-yours'; yours: boolean }
	/** To the people in the room: its open table, and each change to it (room-table.ts). */
	| TableServerMessage
	| TableScriptFeed
	/**
	 * To a friend's phone in the room: the Storyteller handed it the room (plan F14), so it
	 * opens Room transfer with no code to type. Older apps ignore it.
	 */
	| { type: 'transfer-offer' }
	/** To the Storyteller's device: that friend can't be handed the room (gone, or not a friend). */
	| { type: 'transfer-offer-refused' }
	/** To a device that offered to run a game in Public games: only an adult's account may. */
	| { type: 'stand-in-refused' }
	/**
	 * To the phone that sent a message to the Storyteller: whether the room took it (Trevor,
	 * 2026-10-28). Says nothing of what was sent; older apps ignore it.
	 */
	| { type: 'message-delivered'; delivered: boolean }
	/** To the Storyteller's device: where a phone asks to sit (plan J38); never kept. */
	| SitWish
	| WordStopped
	| { type: 'refused'; reason: RefusedReason }
	/**
	 * To the Storyteller's device: the room's public listing now, after it changed or when it
	 * connects; `refused` when a listing was turned down (`sign-in`: not signed in; `age`: the account hasn't
	 * said it is 18 or over; `storytellers`: another of its Storytellers isn't here, signed in and 18
	 * or over).
	 */
	| {
			type: 'listing';
			listing: PublicListing | null;
			refused?: ListingRefusal;
	  }
	| { type: 'closed' };

/** Why a game wasn't put in Public games. */
export type ListingRefusal = 'sign-in' | 'age' | 'suspended' | 'invalid' | 'storytellers';

/**
 * `too-old`: the app must update before it can use the room; the room itself is fine.
 * `removed`: the Storyteller removed this phone for the current game (plan J37), or removed
 * this Public Town display.
 * `sign-in`: the game is in Public games, which only signed-in people can join.
 * `age`: the game is in Public games and this account hasn't said it is 18 or over.
 * `rules`: the game in Public games has rules a newcomer must accept first (core/join-rules).
 * `slow`: a newcomer to a slow game wasn't told that its messages are kept.
 * `turned-away`: the Storyteller turned this phone away from the waiting room; it may ask again.
 * `waiting-room`: a new Public Town display can't join while the waiting room is on.
 * `recorded`: a newcomer to a listed room tagged Recorded or streamed hasn't agreed to it.
 * `spectators`: the room keeps out spectators, and a newcomer could only watch now
 * (room-spectators.ts).
 * `moved`: its person went on in our app, or back in their browser (room-move.ts).
 */
export type RefusedReason =
	| 'no-room'
	| 'not-host'
	| 'room-full'
	| 'too-old'
	| 'removed'
	| 'sign-in'
	| 'age'
	| 'suspended'
	| 'rules'
	| 'recorded'
	| 'slow'
	| 'turned-away'
	| 'waiting-room'
	| 'spectators'
	| 'moved';
