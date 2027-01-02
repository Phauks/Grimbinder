/**
 * Commands: everything the Storyteller can do to a game (04-architecture.md §3). A
 * command is checked against the current game and turned into events; it never changes
 * state itself.
 */
import type { Alignment, CharacterId, Script, PlayerName } from '#lib/core/data/index.ts';
import type { DayMark } from '#lib/core/data/parts/day-mark.ts';
import type { GameRule } from '#lib/core/model/game-rule.ts';
import type { CounterTime } from '#lib/core/data/parts/counter.ts';
import type { DayReminderOverride, NightStepOverride } from '#lib/core/model/overrides.ts';
import type { ExecutionOutcome } from '#lib/core/rules/day/execution-outcome.ts';
import type { AvatarId } from '#lib/core/avatars/index.ts';
import type { FrameId } from '#lib/core/frames/index.ts';
import type { StatChange } from '#lib/core/model/player-stats.ts';
import type {
	AbnormalCause,
	CharacterGuess,
	DayEntryId,
	GuessAnswer,
	DeathCause,
	FakeEvilInfo,
	GenericLook,
	GivenAbility,
	OverrideField,
	Reminder,
	ReminderEffect,
	ReminderId,
	Seat,
	SeatId,
	SeatOverride,
	SpokeHow,
	SymbolColour,
	TileId,
	WishEffect
} from '#lib/core/model/index.ts';

/** A tile to put in the bag (see `Tile`). */
export interface TileSpec {
	shows: CharacterId;
	grimoire: CharacterId;
	reminders?: Reminder[];
}

/** Whose a Storyteller's note is: the game's own, or a seat's. */
export type NoteOwner = 'game' | SeatId;

export type Command =
	| {
			type: 'CreateGame';
			script: Script;
			playerCount: number;
			/** Fabled and Loric in play from the start; the script's own when absent. */
			ruleCharacters?: CharacterId[];
			/** Who runs the game (Trevor, 2026-10-19); empty or missing means none. */
			storytellerName?: string;
	  }
	/**
	 * Replaces the script mid-game (08-script-loading.md §5.6). Seats, reminders, bluffs and
	 * the bag keep their characters; any that are not on the new script are only warned about.
	 */
	| { type: 'ChangeScript'; script: Script }
	/** `position` is the 0-based place in the seating order; the default is the end. */
	| { type: 'AddSeat'; playerName?: PlayerName; position?: number; notInPlay?: true }
	/** Puts seats in play, or takes them out (`Seat.notInPlay`), as one change. */
	| { type: 'SetInPlay'; seatIds: SeatId[]; inPlay: boolean }
	/** Marks a seat as dealt a character no one plays (`Seat.noPlayer`), or played again. */
	| { type: 'SetNoPlayer'; seatId: SeatId; noPlayer: boolean }
	| { type: 'RemoveSeat'; seatId: SeatId }
	/**
	 * Players go to and come from the game's other towns (plan M246, core/modes/town-moves.ts), as
	 * one change in each town. Who comes keeps their seat as it was there, its id too; `position` is
	 * their place once everyone has moved.
	 */
	| { type: 'MoveBetweenTowns'; left: SeatId[]; came: { seat: Seat; position: number }[] }
	/** An empty or missing name clears it. */
	| { type: 'RenameSeat'; seatId: SeatId; playerName?: PlayerName }
	/** The Storyteller's name, shown to players; an empty or missing name clears it. */
	| { type: 'SetStorytellerName'; name?: string }
	/**
	 * Writes one of the Storyteller's private notes on a seat, trimmed, as `SetGameNote` does:
	 * no `noteId` adds a new one (nothing when it is blank).
	 */
	| {
			type: 'SetSeatNote';
			seatId: SeatId;
			noteId?: string;
			title: string;
			text: string;
			hidden: boolean;
	  }
	| { type: 'DeleteSeatNote'; seatId: SeatId; noteId: string }
	/**
	 * The avatar and frame the seat's player picked on their phone (plan R6, L4); a missing one
	 * clears it. Sent by the live room, never typed by the Storyteller.
	 */
	| { type: 'SetSeatLook'; seatId: SeatId; avatar?: AvatarId; frame?: FrameId }
	/**
	 * Writes one of the game's notes, trimmed; no `noteId` adds a new one (nothing when it is
	 * blank).
	 */
	| { type: 'SetGameNote'; noteId?: string; title: string; text: string; hidden: boolean }
	| { type: 'DeleteGameNote'; noteId: string }
	/**
	 * Moves one of the Storyteller's notes to the game or to another seat, as is, in one step:
	 * it goes last there, with that list's next id (Trevor, 2026-11-19: "assign a note to a
	 * player or generally to the game").
	 */
	| { type: 'MoveNote'; noteId: string; from: NoteOwner; to: NoteOwner }
	/**
	 * Puts a character token on a seat. Without `alignment`, an empty seat takes the
	 * default for the character type and a seat that had a character keeps its alignment
	 * (a character change does not change alignment). A Traveller needs `alignment`
	 * unless the seat already has one. `by`: the character whose ability makes the change (the
	 * Pit-Hag's), kept on the seat for the jinxes that hang on it (`Seat.changedBy`).
	 */
	| {
			type: 'AssignCharacter';
			seatId: SeatId;
			characterId: CharacterId;
			alignment?: Alignment;
			by?: CharacterId;
	  }
	| { type: 'ClearCharacter'; seatId: SeatId }
	/**
	 * Two players swap characters and alignments (the Snake Charmer choosing the Demon,
	 * https://wiki.bloodontheclocktower.com/Snake_Charmer), or only characters with
	 * `keepAlignments` (the Barber's haircuts, https://wiki.bloodontheclocktower.com/Barber).
	 */
	/**
	 * Two players swap characters, and alignments unless `keepAlignments` (the Barber's). With
	 * `mark`, that reminder goes on `seatId` once swapped (the Snake Charmer's Poisoned on the
	 * old Demon), as one change.
	 */
	| {
			type: 'SwapCharacters';
			seatId: SeatId;
			withSeatId: SeatId;
			keepAlignments?: true;
			mark?: Reminder;
	  }
	| { type: 'SetAlignment'; seatId: SeatId; alignment: Alignment }
	/**
	 * Gives a player the ability of `characterId` by `via`'s `givesAbility` rule, replacing any
	 * `via` gave them before (the Boffin's good ability on the Demon); without `characterId`
	 * it takes that ability away.
	 */
	| { type: 'SetHeldAbility'; seatId: SeatId; via: CharacterId; characterId?: CharacterId }
	/**
	 * The Storyteller gives a player an ability without changing their character (M34): a
	 * character's, by hand (no `via`) or recorded for the character that gave it (one per
	 * `via`, replacing any it gave before), or free text, shown only. `RemoveAbility` takes
	 * one away.
	 */
	| { type: 'GiveAbility'; seatId: SeatId; ability: GivenAbility }
	| { type: 'RemoveAbility'; seatId: SeatId; ability: GivenAbility }
	/**
	 * Gives the Storyteller the ability of `characterId` by `via`'s `givesAbility` rule (the
	 * Plague Doctor's Minion), replacing any `via` gave before; without it, takes it away.
	 */
	| { type: 'SetStorytellerAbility'; via: CharacterId; characterId?: CharacterId }
	/**
	 * A dead player is reborn as the Traveller `characterId`, alive, keeping their alignment
	 * (the Hindu's first four deaths, https://wiki.bloodontheclocktower.com/Hindu).
	 */
	| { type: 'Reincarnate'; seatId: SeatId; characterId: CharacterId }
	/** Turns a character's optional rule on or off for this game (`Game.optionalRules`). */
	| { type: 'SetOptionalRule'; characterId: CharacterId; on: boolean }
	/**
	 * Marks a player dead or alive. `cause` is optional when marking dead (the Storyteller
	 * can skip it and set it later with `SetDeathCause`); on an already dead player it sets
	 * the cause. Coming back to life clears the cause.
	 */
	/**
	 * Marks a player dead or alive. A death should name its `cause` (Trevor, 2026-10-16:
	 * every death has one); without it the engine warns `no-cause`. Executions and exiles
	 * use `Execute` and `Exile`, which log the day entry too.
	 */
	/**
	 * `day`: the death happened during the day (the board knows; the log does not), so an
	 * ability that marks a player who dies during the day sees it (`afterExecution` `when: day`).
	 */
	| { type: 'SetDead'; seatId: SeatId; dead: boolean; cause?: DeathCause; day?: true }
	/** Records how a dead player died; an undefined `cause` clears it. */
	| { type: 'SetDeathCause'; seatId: SeatId; cause?: DeathCause }
	| { type: 'SpendGhostVote'; seatId: SeatId }
	| { type: 'RestoreGhostVote'; seatId: SeatId }
	/**
	 * The Storyteller calls the final day while a `deadRegainToken` rule is in play (the
	 * Ferryman): every dead player who spent their vote token gets it back, as one step.
	 */
	| { type: 'RegainGhostVotes' }
	/**
	 * `tokenId`: copied from one of the bank's ∞ tokens, so it starts with that token's look.
	 * Without one, a generic reminder may start with a `look` of its own (the bank's # token).
	 */
	| {
			type: 'AddReminder';
			seatId: SeatId;
			reminder: Reminder;
			tokenId?: string;
			look?: GenericLook;
	  }
	| { type: 'MoveReminder'; reminderId: ReminderId; toSeatId: SeatId }
	| { type: 'RemoveReminder'; reminderId: ReminderId }
	/**
	 * A reminder on a Fabled or Loric in play (Trevor, 2026-10-17). Any reminder may go there;
	 * one that is not a Fabled's or Loric's own is allowed with a warning.
	 */
	| {
			type: 'AddRuleReminder';
			characterId: CharacterId;
			reminder: Reminder;
			tokenId?: string;
			look?: GenericLook;
	  }
	/** Moves a reminder from a seat or a rule character onto a Fabled or Loric in play. */
	| { type: 'MoveReminderToRuleCharacter'; reminderId: ReminderId; characterId: CharacterId }
	/**
	 * A reminder on the board that belongs to no seat (Trevor, 2026-10-17). `MoveReminder`
	 * and `MoveReminderToRuleCharacter` give it a holder again; `RemoveReminder` takes it away.
	 */
	| { type: 'PlaceLooseReminder'; reminder: Reminder; tokenId?: string; look?: GenericLook }
	/** Takes a reminder off its seat or Fabled or Loric and leaves it loose on the board. */
	| { type: 'LoosenReminder'; reminderId: ReminderId }
	/** The Storyteller's text on a reminder; empty clears it. */
	| { type: 'SetReminderNote'; reminderId: ReminderId; note?: string }
	/** The generic reminder's middle symbol; none, or blank, clears it. */
	| { type: 'SetReminderSymbol'; reminderId: ReminderId; symbol?: string }
	/** The colour of the generic reminder's symbol; none clears it. */
	| { type: 'SetReminderSymbolColour'; reminderId: ReminderId; colour?: SymbolColour }
	/** The generic reminder's icon symbol filled or as an outline. */
	| { type: 'SetReminderSymbolFill'; reminderId: ReminderId; fill: boolean }
	/** Whether a number token goes up by one each dawn or dusk (plan M53); none stops it. */
	| { type: 'SetReminderCountsUp'; reminderId: ReminderId; countsUp?: CounterTime }
	/**
	 * Moves the counting reminders for a new day (`dawn`) or night (`dusk`) (plan M53): each
	 * character's run of day or night tokens gains the next one, and number tokens set to count
	 * up go up by one (`counterMoves`). `numbersOnly`: only the number tokens (the Storyteller's
	 * setting leaves the characters' runs alone, but each number token was set to count up).
	 */
	| { type: 'AdvanceCounters'; at: CounterTime; numbersOnly?: true }
	/**
	 * The effect the Storyteller picked for a reminder whose rules let them pick one
	 * (`pickedEffect`: the Angel's Something Bad); none clears it.
	 */
	| { type: 'SetReminderEffect'; reminderId: ReminderId; effect?: ReminderEffect }
	/**
	 * The character the player carrying a reminder is mad as (`madAs`: the Cerenovus's Mad,
	 * M36); none clears it.
	 */
	| { type: 'SetReminderMadAs'; reminderId: ReminderId; characterId?: CharacterId }
	/** A new reusable ∞ token at the end of the bank's ones (plan B9). */
	| { type: 'AddGenericToken'; look?: GenericLook }
	/** Replaces a bank ∞ token's look; the copies already placed keep theirs. */
	| { type: 'SetGenericToken'; tokenId: string; look: GenericLook }
	| { type: 'RemoveGenericToken'; tokenId: string }
	/**
	 * Places several reminders at once, such as the suggested setup reminders
	 * (`setupReminders`, `placeableSetupReminders`). Each becomes a normal reminder that can
	 * be moved or removed; undo takes them all back in one step.
	 */
	| { type: 'ApplySetupReminders'; placements: { seatId: SeatId; reminder: Reminder }[] }
	/** Swaps two players' places in the seating order (the Matron). */
	| { type: 'SwapSeats'; seatA: SeatId; seatB: SeatId }
	/**
	 * Every player moves one place round the seating order, keeping their character,
	 * reminders and state. Clockwise is the seating order: the player in seat 1 goes to seat 2
	 * and the last player to seat 1.
	 */
	| { type: 'RotateSeats'; direction: 'clockwise' | 'anticlockwise' }
	/** Moves a player to `position` (0-based) in the seating order; the others close up. */
	| { type: 'MoveSeat'; seatId: SeatId; position: number }
	/**
	 * Count off (plan J40): the whole table in its new order, seat 1 first, as the players
	 * counted round the clock. An entry with no seat is a new one; a name renames its seat.
	 * Every seat now at the table is listed once.
	 */
	| { type: 'CountOff'; seats: { seatId?: SeatId; playerName?: PlayerName }[] }
	| { type: 'SetOverride'; seatId: SeatId; override: SeatOverride }
	| { type: 'ClearOverride'; seatId: SeatId; field: OverrideField }
	/**
	 * The Storyteller's night-order overrides, kept in the order they apply. `index` is the
	 * 0-based place in `Game.nightOrderOverrides`; `Add` appends unless `index` is given.
	 */
	| { type: 'AddNightStepOverride'; override: NightStepOverride; index?: number }
	| { type: 'ReplaceNightStepOverride'; index: number; override: NightStepOverride }
	| { type: 'RemoveNightStepOverride'; index: number }
	/** The same for the pre-day reminders (`Game.dayReminderOverrides`). */
	| { type: 'AddDayReminderOverride'; override: DayReminderOverride; index?: number }
	| { type: 'ReplaceDayReminderOverride'; index: number; override: DayReminderOverride }
	| { type: 'RemoveDayReminderOverride'; index: number }
	/** Fabled and Loric only. */
	| { type: 'AddRuleCharacter'; characterId: CharacterId }
	| { type: 'RemoveRuleCharacter'; characterId: CharacterId }
	/** A special rule file, kept whole; adding one the game has replaces it. */
	| { type: 'AddRule'; rule: GameRule }
	| { type: 'RemoveRule'; ruleId: string }
	/** Replaces bluff set `set` (0-based); `set` equal to the number of sets adds one. */
	| { type: 'SetBluffs'; set: number; characterIds: CharacterId[] }
	| { type: 'RemoveBluffSet'; set: number }
	/** Names a bluff set after the Demon's; an empty name brings back its default. */
	| { type: 'RenameBluffSet'; set: number; name: string }
	/**
	 * Replaces what a player who believes they are the Demon (the Lunatic) is shown: their
	 * fake Minions, a decoy Lunatic and the decoy's picks. An empty one clears it.
	 */
	| { type: 'SetFakeEvilInfo'; seatId: SeatId; info: FakeEvilInfo }
	/** Replaces the bag. Tiles are shuffled unless `shuffle` is false. */
	| {
			type: 'BuildBag';
			tiles: TileSpec[];
			includeTravellers: boolean;
			shuffle?: boolean;
			/** "Is The …" reminders for characters in play with no tile (Drunk, Marionette). */
			unseated?: Reminder[];
	  }
	| { type: 'ClearBag' }
	/** A player takes a tile: `tileId` when they picked one, otherwise the next in order. */
	| { type: 'DrawTile'; seatId: SeatId; tileId?: TileId }
	/**
	 * The player has seen their tile: its grimoire character and reminders go on their
	 * seat. A Traveller tile needs `alignment`.
	 */
	| { type: 'ConfirmDraw'; tileId: TileId; alignment?: Alignment }
	/** The player puts the tile back; it returns to a random place in the bag. */
	| { type: 'CancelDraw'; tileId: TileId }
	/**
	 * Dealt tiles change hands among the seats that hold them, before anyone sees theirs: two
	 * swapped, or all dealt again (Trevor, 2026-12-22). Each tile brings its character, what
	 * its player is shown, its alignment and its own reminders to the new seat.
	 */
	| { type: 'MoveDealtTiles'; moves: { tileId: TileId; seatId: SeatId }[] }
	/**
	 * One more player joins mid-draw instead of as a Traveller (the fair late seat, Trevor,
	 * 2026-10-30): a seat for them, new characters for the drawn players in `changes`, and
	 * the tiles still in the bag become `bag`. Each changed player who has confirmed a draw
	 * is woken first on the first night and shown their new character.
	 */
	| {
			type: 'AddLatePlayer';
			/**
			 * One or more late players (Trevor, 2026-10-30), each where the Storyteller placed
			 * them: `position` is in the seating as it was before any of them joined.
			 */
			players: { playerName?: PlayerName; position?: number }[];
			changes: { seatId: SeatId; characterId: CharacterId }[];
			bag: TileSpec[];
	  }
	// ── The day log (`Game.today`). Every entry can be removed or edited: an override. ──
	/** Logs a nomination: who nominated whom. Votes are recorded with `RecordVotes`. */
	| { type: 'Nominate'; nominator?: SeatId; nominee: SeatId }
	/** Changes who nominated whom in a logged nomination. */
	| { type: 'EditNomination'; entryId: DayEntryId; nominator?: SeatId; nominee: SeatId }
	/**
	 * Records the player a nominee chose in a logged nomination (the Big Wig's speaker);
	 * undefined clears it.
	 */
	| { type: 'ChooseForNomination'; entryId: DayEntryId; chosen?: SeatId }
	/**
	 * Records who voted on a logged nomination (M9a); undefined `voters` clears the record. It
	 * spends each dead voter's ghost vote and each used vote token (`GiveVoteToken`), and gives
	 * back those an earlier record of it spent. It never refuses a vote the rules forbid: it
	 * warns (a Butler voting without their Master, a Zealot not voting, a voter with no ghost
	 * vote or vote token).
	 */
	| { type: 'RecordVotes'; entryId: DayEntryId; voters?: SeatId[] }
	/**
	 * A dead player gives their vote token to a player whose character needs one to vote (the
	 * Beggar): `from` spends their ghost vote and `to` holds one more token.
	 */
	| { type: 'GiveVoteToken'; from: SeatId; to: SeatId }
	/**
	 * Sets the numbers the game keeps for players (`playerStats`), one or many as one step. Each is
	 * kept within what the stat may be; a player who runs out of one that ends them dies.
	 */
	| { type: 'SetStats'; changes: readonly StatChange[] }
	/**
	 * Marks one of today's yes-or-no facts (whether the Demon voted, for the Flowergirl), and
	 * swaps the tokens of each character in play that shows it (`dayMark`); undefined clears it.
	 */
	| { type: 'SetDayMark'; mark: DayMark; value?: boolean }
	/** Today's count for a character's `dayTally` (the Yaggababble's phrase); 0 clears it. */
	| { type: 'SetDayTally'; characterId: CharacterId; count: number }
	/**
	 * Stores a value the Storyteller chose during prep (the Yaggababble's secret phrase) as
	 * `Game.prepValues[key]`, `key` from `prepValueKey`; no `value` or an empty one clears it.
	 */
	| { type: 'SetPrepValue'; key: string; value?: string }
	/**
	 * Executes a player. A living player whom the grimoire says cannot die to an execution
	 * (the Devil's Advocate, the Tea Lady, the Sailor, a "can't die" override) is logged as
	 * executed and alive, unless `dies` says the Storyteller ruled otherwise. `savedBy` is the
	 * character the Storyteller says saved them (the Execution sheet's Saved by, such as the
	 * Pacifist's "might not die"), applied even when the grimoire disagrees, with a warning.
	 * `cause` is the character whose ability executed them (the Virgin's), recorded as the cause
	 * of death instead of a plain execution. `outcome` is an ability that decided it
	 * (`executionOutcome`): `failed` logs a failed execution and nobody dies (the Legion's
	 * only evil voted, the Judge's forced fail); `forced` executes them whatever the vote (the
	 * Judge's forced pass, the Vizier's execute now). A character whose day use is marked
	 * (`dayUse`, the Judge's once per game) gets it marked used on this player.
	 */
	| {
			type: 'Execute';
			seatId: SeatId;
			dies?: boolean;
			savedBy?: CharacterId;
			cause?: CharacterId;
			outcome?: ExecutionOutcome;
	  }
	/**
	 * Sets the character a seat pretends to be while a character whose rules allow a pretend
	 * evil team is in play (`pretendTeam`, the Atheist: M26); no `characterId` clears it. It warns,
	 * never refuses: no such character in play, a character that is not a Minion or Demon, or one
	 * not on the script.
	 */
	| { type: 'SetPretend'; seatId: SeatId; characterId?: CharacterId }
	/**
	 * Logs that a player nominated the Storyteller, which any living player may do
	 * (https://wiki.bloodontheclocktower.com/Atheist). It counts as their nomination today.
	 */
	| { type: 'NominateStoryteller'; nominator: SeatId }
	/**
	 * Logs that the Storyteller was executed. It ends the game (`gameEnds`): good wins if a
	 * character in play says so (`storyteller-executed`, the Atheist), otherwise evil.
	 */
	| { type: 'ExecuteStoryteller' }
	/**
	 * Logs a Traveller's exile and marks them dead by exile, if alive. Not an execution. As
	 * with `Execute`, a player whom the grimoire says cannot die (the Tea Lady's Cannot Die) is
	 * logged as exiled and alive unless `dies`; `savedBy` is the character the Storyteller says
	 * kept them alive (the Deviant who was funny), applied even when the grimoire disagrees,
	 * with a warning.
	 */
	| { type: 'Exile'; seatId: SeatId; dies?: boolean; savedBy?: CharacterId }
	/**
	 * Logs that a character used its ability. A character with a "No Ability" reminder
	 * token gets it placed on the seat; otherwise only the use is logged. `on` is the player
	 * the use was about, when its rules ask (`dayUse`: the Slayer's choice, the Virgin's
	 * nominator). `passed` says whether the vote it called passed (`dayUse.vote`: the Cult
	 * Leader's cult vote). `stops` is the character whose ability the use stopped, by a jinx
	 * with it (`ability-stopped`: the Mayor stopping the riot).
	 */
	| {
			type: 'UseAbility';
			seatId: SeatId;
			characterId: CharacterId;
			on?: SeatId;
			passed?: boolean;
			stops?: CharacterId;
	  }
	/**
	 * A free-text note about a character (any length; may be empty with `guesses`). `holds`
	 * marks a statement true or false (L58); `answer` answers a guess at the player's own
	 * ability (the Amnesiac's), or `customAnswer` in the Storyteller's own words.
	 */
	/** The Storyteller spoke for a seat no one plays (`spoke`), privately or publicly. */
	| { type: 'SpeakForSeat'; seatId: SeatId; how?: SpokeHow }
	/** The Storyteller added a seat's vote to today's nomination (`seat-vote`, Seats Rise Up). */
	| { type: 'VoteForSeat'; seatId: SeatId }
	| {
			type: 'DayNote';
			characterId: CharacterId;
			seatId?: SeatId;
			text: string;
			guesses?: CharacterGuess[];
			holds?: boolean;
			answer?: GuessAnswer;
			customAnswer?: string;
			/** Written during the night for the coming day: New day keeps it for that day. */
			forComingDay?: boolean;
	  }
	/** Replaces a note's text, guesses, truth and answer (leaving one out clears it). */
	| {
			type: 'EditDayNote';
			entryId: DayEntryId;
			text: string;
			guesses?: CharacterGuess[];
			holds?: boolean;
			answer?: GuessAnswer;
			customAnswer?: string;
	  }
	/**
	 * Records what a waking character was shown (`seatId` is the waking player), placing
	 * reminder tokens such as the Washerwoman's "Townsfolk" and "Wrong". A later record for
	 * the same seat and character is what the night order shows: the Storyteller's override.
	 */
	| {
			type: 'RecordNightInfo';
			seatId: SeatId;
			characterId: CharacterId;
			text: string;
			reminders?: { seatId: SeatId; reminder: Reminder }[];
			/** The info or ability worked abnormally because of these (see `abnormalCauses`). */
			abnormal?: AbnormalCause[];
	  }
	/**
	 * Logs a wish a character's player made (its `wish` rule: the Wizard's), granted or
	 * declined, with the Storyteller's price and clue and a standard `effect`. With `entryId`,
	 * replaces that wish in today's log.
	 */
	| {
			type: 'RecordWish';
			entryId?: DayEntryId;
			seatId: SeatId;
			characterId: CharacterId;
			text: string;
			granted: boolean;
			price?: string;
			clue?: string;
			effect?: WishEffect;
	  }
	/**
	 * Names the two Storytellers of a `twoStorytellers` rule character (the Knaves) and says
	 * which one lies; an empty name means "Storyteller 1" or "2", no `liar` means undecided.
	 */
	| { type: 'SetStorytellers'; names?: [string, string]; liar?: 0 | 1 }
	/** The two Storytellers switch: the liar tells the truth, the other lies. */
	| { type: 'SwitchStorytellers' }
	/** Which Storyteller a player went to for today's information; none clears it. */
	| { type: 'SetStorytellerVisit'; seatId: SeatId; storyteller?: 0 | 1 }
	/**
	 * Removes a day-log entry and undoes what it did to the grimoire: an execution's death
	 * (if still dead by execution) and the reminder tokens an ability use or night info placed
	 * (if still there).
	 */
	| { type: 'RemoveDayEntry'; entryId: DayEntryId }
	/**
	 * Closes the day log and starts an empty one; the old one is kept as history. The
	 * Storyteller does this by hand ("New day"); opening the night order never does. It is
	 * Dawn, so the reminders whose rules say they last until dawn come off (`reminderEnds`, the
	 * Monk's Safe) and the Flowergirl's and Town Crier's tokens swap. `keepReminders` (the
	 * Storyteller setting "Take reminders off on time" off) leaves every reminder as it is.
	 */
	| {
			type: 'NewDay';
			keepReminders?: boolean;
			/**
			 * The Storyteller is asked which run-out reminders come off (Settings, Remove reminders
			 * that run out: Ask at dawn to remove): the Flowergirl's and Town Crier's tokens still
			 * swap, but no timed reminder comes off by itself.
			 */
			askReminders?: boolean;
	  }
	/**
	 * Dusk: the day is over and the night begins. Takes off the reminders whose rules say they
	 * last until dusk (`reminderEnds`, the Poisoner's Poisoned); ticking the night's Dusk step
	 * sends it. `keepReminders` leaves them, as for New day.
	 */
	| { type: 'Dusk'; keepReminders?: boolean };

export type CommandType = Command['type'];
export type CommandOf<T extends CommandType> = Extract<Command, { type: T }>;
