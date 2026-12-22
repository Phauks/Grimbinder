/**
 * Events: what happened, fully resolved. Events carry every id, time and random outcome,
 * so replaying the log rebuilds exactly the same game with no context at all.
 *
 * Saved games store events, so changing an event's shape needs a saved-game migration
 * (`#lib/core/engine/persistence.ts`).
 */
import type { Alignment, CharacterId, Script, PlayerName } from '#lib/core/data/index.ts';
import type { DayMark } from '#lib/core/data/parts/day-mark.ts';
import type { GameRule } from '#lib/core/model/game-rule.ts';
import type { CounterTime } from '#lib/core/data/parts/counter.ts';
import type { DayReminderOverride, NightStepOverride } from '#lib/core/model/overrides.ts';
import type { AvatarId } from '#lib/core/avatars/index.ts';
import type { FrameId } from '#lib/core/frames/index.ts';
import type {
	DayEntry,
	DayEntryId,
	DeathCause,
	FakeEvilInfo,
	GameId,
	GameNote,
	GenericToken,
	GivenAbility,
	OverrideField,
	Reminder,
	ReminderEffect,
	ReminderId,
	ReminderInstance,
	SeatId,
	SeatOverride,
	StorytellerPair,
	SymbolColour,
	Tile,
	TileId
} from '#lib/core/model/index.ts';

export type GameEvent =
	| { type: 'GameCreated'; gameId: GameId; createdAt: number; script: Script; seatIds: SeatId[] }
	/** Replaces `Game.script`; nothing else changes. */
	| { type: 'ScriptChanged'; script: Script }
	| {
			type: 'SeatAdded';
			seatId: SeatId;
			position: number;
			playerName?: PlayerName;
			notInPlay?: true;
	  }
	| { type: 'SeatInPlaySet'; seatId: SeatId; inPlay: boolean }
	| { type: 'NoPlayerSet'; seatId: SeatId; noPlayer: boolean }
	| { type: 'SeatRemoved'; seatId: SeatId }
	| { type: 'SeatRenamed'; seatId: SeatId; playerName?: PlayerName }
	/** Adds or replaces the seat's note with `note.noteId`. */
	| { type: 'SeatNoteSaved'; seatId: SeatId; note: GameNote }
	| { type: 'SeatNoteDeleted'; seatId: SeatId; noteId: string }
	/** The seat's avatar and frame; a missing one clears it. */
	| { type: 'SeatLookSet'; seatId: SeatId; avatar?: AvatarId; frame?: FrameId }
	/** Adds or replaces the game note with `note.noteId`. */
	| { type: 'GameNoteSet'; note: GameNote }
	| { type: 'GameNoteDeleted'; noteId: string }
	/**
	 * No `alignment`: not chosen yet (a Traveller's), so the seat has none. `by`: the character
	 * whose ability made the change (`Seat.changedBy`).
	 */
	| {
			type: 'CharacterAssigned';
			seatId: SeatId;
			characterId: CharacterId;
			alignment?: Alignment;
			by?: CharacterId;
	  }
	| { type: 'CharacterCleared'; seatId: SeatId }
	| { type: 'AlignmentSet'; seatId: SeatId; alignment: Alignment }
	/** Sets (or, without `characterId`, takes away) the ability `via` gives this player. */
	| { type: 'HeldAbilitySet'; seatId: SeatId; via: CharacterId; characterId?: CharacterId }
	/** The Storyteller gave this player an ability, or took it away (`GiveAbility`). */
	| { type: 'AbilityGiven'; seatId: SeatId; ability: GivenAbility }
	| { type: 'AbilityRemoved'; seatId: SeatId; ability: GivenAbility }
	/** Sets (or, without `characterId`, takes away) the ability `via` gives the Storyteller. */
	| { type: 'StorytellerAbilitySet'; via: CharacterId; characterId?: CharacterId }
	/** Joins `Game.reincarnated`; the character and life come from the events before it. */
	| { type: 'SeatReincarnated'; seatId: SeatId }
	| { type: 'OptionalRuleSet'; characterId: CharacterId; on: boolean }
	/** `cause` only with `dead: true`; `dead: false` clears any cause. */
	/** `impaired`: their ability was not working as they died (drunk or poisoned). */
	| { type: 'DeathSet'; seatId: SeatId; dead: boolean; cause?: DeathCause; impaired?: true }
	/** No `cause` clears it. */
	| { type: 'DeathCauseSet'; seatId: SeatId; cause?: DeathCause }
	| { type: 'GhostVoteSpent'; seatId: SeatId }
	| { type: 'GhostVoteRestored'; seatId: SeatId }
	/** The vote tokens a player holds (`Seat.voteTokens`); 0 clears it. */
	| { type: 'VoteTokensSet'; seatId: SeatId; count: number }
	| { type: 'ReminderAdded'; seatId: SeatId; reminder: ReminderInstance }
	| { type: 'ReminderMoved'; reminderId: ReminderId; toSeatId: SeatId }
	| { type: 'ReminderRemoved'; reminderId: ReminderId }
	| { type: 'RuleReminderAdded'; characterId: CharacterId; reminder: ReminderInstance }
	| { type: 'ReminderMovedToRuleCharacter'; reminderId: ReminderId; characterId: CharacterId }
	| { type: 'LooseReminderPlaced'; reminder: ReminderInstance }
	| { type: 'ReminderLoosened'; reminderId: ReminderId }
	| { type: 'ReminderNoteSet'; reminderId: ReminderId; note?: string }
	/** No `effect` clears it. */
	| { type: 'ReminderEffectSet'; reminderId: ReminderId; effect?: ReminderEffect }
	/** No `characterId` clears it. */
	| { type: 'ReminderMadAsSet'; reminderId: ReminderId; characterId?: CharacterId }
	| { type: 'ReminderSymbolSet'; reminderId: ReminderId; symbol?: string }
	| { type: 'ReminderSymbolColourSet'; reminderId: ReminderId; colour?: SymbolColour }
	/** Without `fill`, the symbol goes back to an outline. */
	| { type: 'ReminderSymbolFillSet'; reminderId: ReminderId; fill?: true }
	/** No `countsUp` stops it counting. */
	| { type: 'ReminderCountsUpSet'; reminderId: ReminderId; countsUp?: CounterTime }
	| { type: 'GenericTokenAdded'; token: GenericToken }
	/** Replaces the bank ∞ token with the same `tokenId`. */
	| { type: 'GenericTokenSet'; token: GenericToken }
	| { type: 'GenericTokenRemoved'; tokenId: string }
	| { type: 'StorytellerNameSet'; name?: string }
	| { type: 'SeatsSwapped'; seatA: SeatId; seatB: SeatId }
	/** The whole seating order, the same seats in a new order (RotateSeats, MoveSeat). */
	| { type: 'SeatingReordered'; seating: SeatId[] }
	| { type: 'OverrideSet'; seatId: SeatId; override: SeatOverride }
	| { type: 'OverrideCleared'; seatId: SeatId; field: OverrideField }
	| { type: 'NightStepOverrideAdded'; index: number; override: NightStepOverride }
	| { type: 'NightStepOverrideReplaced'; index: number; override: NightStepOverride }
	| { type: 'NightStepOverrideRemoved'; index: number }
	| { type: 'DayReminderOverrideAdded'; index: number; override: DayReminderOverride }
	| { type: 'DayReminderOverrideReplaced'; index: number; override: DayReminderOverride }
	| { type: 'DayReminderOverrideRemoved'; index: number }
	| { type: 'RuleAdded'; rule: GameRule }
	| { type: 'RuleRemoved'; ruleId: string }
	| { type: 'BluffsSet'; set: number; characterIds: CharacterId[] }
	| { type: 'BluffSetRemoved'; set: number }
	| { type: 'BluffSetRenamed'; set: number; name: string }
	/** No `info` clears it. */
	| { type: 'FakeEvilInfoSet'; seatId: SeatId; info?: FakeEvilInfo }
	| {
			type: 'BagBuilt';
			tiles: Tile[];
			order: TileId[];
			includeTravellers: boolean;
			unseated?: Reminder[];
	  }
	| { type: 'BagCleared' }
	| { type: 'TileDrawn'; tileId: TileId; seatId: SeatId }
	| { type: 'DrawConfirmed'; tileId: TileId }
	/** The tile goes back into the bag at `position` in the draw order. */
	| { type: 'DrawCancelled'; tileId: TileId; position: number }
	/** A tile now shows and puts in the grimoire other characters (a late player joined). */
	| {
			type: 'TileRecast';
			tileId: TileId;
			shows: CharacterId;
			grimoire: CharacterId;
			reminders: Reminder[];
	  }
	/** A new tile goes into the bag at `position` in the draw order. */
	| { type: 'TileAdded'; tile: Tile; position: number }
	/** A tile still in the bag leaves the game. */
	| { type: 'TileRemoved'; tileId: TileId }
	/** A new entry at the end of today's log (its own effects are separate events). */
	| { type: 'DayEntryAdded'; entry: DayEntry }
	/** Replaces the entry with the same `entryId`. */
	| { type: 'DayEntryReplaced'; entry: DayEntry }
	| { type: 'DayEntryRemoved'; entryId: DayEntryId }
	/** No `value` clears the mark. */
	| { type: 'DayMarkSet'; mark: DayMark; value?: boolean }
	/** Today's count for a character's `dayTally`; 0 with no deaths clears it. */
	| { type: 'DayTallySet'; characterId: CharacterId; count: number }
	/** A player killed today by a character's `dayTally` ability (the Yaggababble's). */
	| { type: 'DayTallyDeath'; characterId: CharacterId; seatId: SeatId }
	/** No `value` clears it. */
	| { type: 'PrepValueSet'; key: string; value?: string }
	/** No `characterId` clears the seat's pretend character. */
	| { type: 'PretendSet'; seatId: SeatId; characterId?: CharacterId }
	/** Replaces `Game.storytellerPair`; no `pair` clears it. */
	| { type: 'StorytellerPairSet'; pair?: StorytellerPair }
	/** Which Storyteller the player went to today; no `storyteller` clears it. */
	| { type: 'StorytellerVisitSet'; seatId: SeatId; storyteller?: 0 | 1 }
	/** Today's log moves to `pastDays` and an empty one starts. */
	| { type: 'DayStarted'; at: number }
	/**
	 * Back to a night or day already played with the board kept as it is: `days` days have begun,
	 * the last one's log is today's again, and the logs after it go.
	 */
	| { type: 'DayReopened'; days: number; phase: 'night' | 'day' };

export type GameEventType = GameEvent['type'];
export type EventOf<T extends GameEventType> = Extract<GameEvent, { type: T }>;
