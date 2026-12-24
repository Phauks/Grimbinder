/**
 * The game state a grimoire holds (04-architecture.md §3, as revised 2026-10-15).
 *
 * Game terms: a character has a *type* (townsfolk ... loric), a player has an *alignment*
 * (good/evil). A *seat* is a player wherever they sit; *seating* is the clockwise order.
 * Fabled and Loric are *rule characters* held on the game, never on a seat.
 *
 * State is only ever changed by the engine's reducer (`#lib/core/engine`), so these types
 * are plain, JSON-serialisable data.
 */
import type {
	Alignment,
	CharacterId,
	ReminderLabel,
	Script,
	PlayerName
} from '#lib/core/data/index.ts';
import type { CounterTime } from '#lib/core/data/parts/counter.ts';
import type { DayMark } from '#lib/core/data/parts/day-mark.ts';
import type { ReminderEffectKind } from '#lib/core/data/parts/picked-effect.ts';
// Type-only: the Storyteller's night-order and day-reminder overrides are defined next to
// the rules that apply them, and stored on the game.
import type { DayReminderOverride, NightStepOverride } from '#lib/core/model/overrides.ts';
import type { GameRule } from '#lib/core/model/game-rule.ts';
import type { FrameId } from '#lib/core/frames/index.ts';
import type { AvatarId } from '#lib/core/avatars/index.ts';

export type GameId = string;
export type SeatId = string;
/** Identifies one reminder token placed in the grimoire. */
export type ReminderId = string;
/** Identifies one tile in the bag. */
export type TileId = string;
/** Identifies one entry in a day log. */
export type DayEntryId = string;

/**
 * A reminder token as TPI's data names it: the character it belongs to and its text,
 * e.g. `{ characterId: 'drunk', label: 'Is The Drunk' }` or `{ characterId: 'zombuul',
 * label: 'Dead' }`.
 */
export interface Reminder {
	characterId: CharacterId;
	label: ReminderLabel;
	/**
	 * The seat whose copy of the character this token is, when the character is in play more
	 * than once (Trevor, 2026-10-19: a good and an evil Imp each have their own tokens, in
	 * their own colours). None when there is only one, or it isn't known.
	 */
	ownerSeatId?: SeatId;
}

/** A reminder token placed in the grimoire. It belongs to a seat and moves with it. */
export interface ReminderInstance extends Reminder {
	reminderId: ReminderId;
	/** The Storyteller's own words on it; only the generic ∞ reminder has one so far. */
	note?: string;
	/**
	 * What the generic reminder shows in its middle (Trevor, 2026-10-19: chosen per token): a
	 * symbol's icon id or an emoji. None shows a blank token.
	 */
	symbol?: string;
	/**
	 * The colour of the generic reminder's symbol (Trevor, 2026-10-20). None is the reminder's
	 * own ink. An emoji keeps its own colours.
	 */
	symbolColour?: SymbolColour;
	/**
	 * The generic reminder's icon symbol drawn filled instead of as an outline, chosen per
	 * token (Trevor, 2026-10-23). An emoji is unaffected.
	 */
	symbolFill?: true;
	/**
	 * The character reminder a generic one was copied from (Trevor, 2026-10-27: dragged onto
	 * "+ New token"): it shows that character's art while it has no symbol, and is placed with
	 * the seats that reminder fits suggested.
	 */
	like?: Reminder;
	/**
	 * A number token that goes up by one each dusk (`dusk`, Each night) or dawn (`dawn`, Each
	 * day) (plan M53, Trevor 2026-11-04: "make these automatically tick up"), as the Storyteller's
	 * Move counting reminders setting says. None stays as it is.
	 */
	countsUp?: CounterTime;
	/**
	 * The effect the Storyteller picked for a reminder whose rules let them (`pickedEffect`: the
	 * Angel's Something Bad, Trevor 2026-11-02). None until picked; their own words go in `note`.
	 */
	effect?: ReminderEffect;
	/**
	 * The character the player carrying it is mad as, recorded on the night step of a reminder
	 * whose rules say so (`madAs` with `mad: "carrier"`: the Cerenovus's Mad, M36). None until
	 * chosen.
	 */
	madAs?: CharacterId;
	/**
	 * The days begun when it was placed (`game.pastDays.length`, so 0 is before the first
	 * dawn). Says whether a dawn has passed since, for a reminder that comes off at dusk
	 * tomorrow (`reminderEnds`). None on tokens saved before it was recorded.
	 */
	placedDays?: number;
}

/**
 * A picked reminder effect (`REMINDER_EFFECTS`). `night` is the next night after it was picked
 * (numbered as the day view numbers them, `rules/game-phase.ts`): `no-kill` stops its player
 * killing on that night only; a day-long one (`no-vote-today`, `no-ability-today`) lasts from
 * the day before that night until the New day after it. The rest last while it is marked.
 */
export interface ReminderEffect {
	kind: ReminderEffectKind;
	night: number;
}

/**
 * What a generic reminder looks like: its text, its symbol and how the symbol is drawn, and
 * the character reminder it copies, if any.
 */
export type GenericLook = Pick<
	ReminderInstance,
	'note' | 'symbol' | 'symbolColour' | 'symbolFill' | 'like' | 'countsUp'
>;

/**
 * A reusable ∞ token in the reminder bank (plan B9, Trevor 2026-10-23: "Tokens only"): made
 * with "+ New token", it stays in the bank, and every copy pulled from it starts with its
 * look. Changing it later leaves the copies already placed as they are.
 */
export interface GenericToken extends GenericLook {
	tokenId: string;
}

/**
 * A number as a generic reminder's symbol (plan M35, Trevor 2026-11-03: "a new generic token
 * that is only used for numbers"): `#` and the number, so a number token is an ∞ token in all
 * else (its copies, its colour, its text, dragging it onto "+ New token").
 */
const NUMBER_SYMBOL = /^#(\d{1,2})$/;
/** The numbers a number token can show (a drop-down, as every number in the app is picked). */
export const REMINDER_NUMBER_MIN = 0;
export const REMINDER_NUMBER_MAX = 20;

/** The symbol that shows `n`. */
export const numberSymbol = (n: number): string => `#${n}`;

/** The number a symbol shows; undefined for any other symbol, or a number out of range. */
export function symbolNumber(symbol: string | undefined): number | undefined {
	const match = symbol === undefined ? null : NUMBER_SYMBOL.exec(symbol);
	if (!match) return undefined;
	const n = Number(match[1]);
	return n >= REMINDER_NUMBER_MIN && n <= REMINDER_NUMBER_MAX ? n : undefined;
}

/** Whether a symbol is meant as a number (`#` first), in range or not. */
export const isNumberSymbol = (symbol: string | undefined): boolean => !!symbol?.startsWith('#');

/** The look of the bank's # token (plan M35): a copy lands showing 1. */
export const NUMBER_TOKEN_LOOK: Readonly<GenericLook> = { symbol: numberSymbol(1) };

/** The preset colours a generic reminder's symbol can take, each one of the theme's own. */
export const SYMBOL_COLOURS = ['blue', 'red', 'purple', 'gold', 'green'] as const;
export type SymbolColourPreset = (typeof SYMBOL_COLOURS)[number];
/**
 * A generic reminder's symbol colour: a preset, or any colour the person picks, as `#` and six
 * lower-case hex digits (Trevor, 2026-11-10: "at least option for full custom").
 */
export type SymbolColour = SymbolColourPreset | `#${string}`;
const CUSTOM_COLOUR = /^#[0-9a-f]{6}$/;

/** Whether a value is a symbol colour a token can hold: a preset or a picked `#rrggbb`. */
export function isSymbolColour(value: unknown): value is SymbolColour {
	return (
		SYMBOL_COLOURS.includes(value as SymbolColourPreset) ||
		(typeof value === 'string' && CUSTOM_COLOUR.test(value))
	);
}

/** Whether a symbol colour is one of the presets, not a picked one. */
export const isPresetColour = (colour: SymbolColour | undefined): colour is SymbolColourPreset =>
	SYMBOL_COLOURS.includes(colour as SymbolColourPreset);

/**
 * A character's icon as a generic reminder's symbol (Trevor, 2026-11-10: a custom token "can
 * invoke character icons, from on script or off script"): `@` and the character's id.
 */
const CHARACTER_SYMBOL = '@';

/** The symbol that shows this character's icon. */
export const characterSymbol = (id: CharacterId): string => `${CHARACTER_SYMBOL}${id}`;

/** The character whose icon a symbol shows; undefined for any other symbol. */
export function symbolCharacter(symbol: string | undefined): CharacterId | undefined {
	return symbol?.startsWith(CHARACTER_SYMBOL) && symbol.length > CHARACTER_SYMBOL.length
		? (symbol.slice(CHARACTER_SYMBOL.length) as CharacterId)
		: undefined;
}

/**
 * The generic ∞ reminder's `characterId` (Trevor, 2026-10-18: one plain reminder, as many as
 * needed, with optional text, instead of a custom reminder). It belongs to no character.
 */
export const GENERIC_REMINDER_ID = 'generic';

/**
 * What a Storyteller override replaces. Overrides win over anything the rules conclude:
 * - `registersAsDead`: whether abilities treat the player as dead;
 * - `alignment`: the alignment the rules use for this player;
 * - `character`: the player's true character for the rules;
 * - `canDie`: whether the player can die (behaviours such as the Tea Lady ask this).
 */
export type SeatOverride =
	| { field: 'registersAsDead'; value: boolean; note?: string }
	| { field: 'alignment'; value: Alignment; note?: string }
	| { field: 'character'; value: CharacterId; note?: string }
	| { field: 'canDie'; value: boolean; note?: string };

export type OverrideField = SeatOverride['field'];
export const OVERRIDE_FIELDS = [
	'registersAsDead',
	'alignment',
	'character',
	'canDie'
] as const satisfies readonly OverrideField[];

/**
 * How a player died, when the Storyteller recorded it: executed, exiled (Travellers),
 * killed by the Demon, a character's ability (its id), or something else. Undefined means
 * not recorded. The app does not track day or night, so the cause is never inferred.
 * Exile is not an execution (https://wiki.bloodontheclocktower.com/Exile).
 */
export type DeathCause = 'execution' | 'exile' | 'demon' | 'other' | CharacterId;

/** The death causes that are not a character. */
export const GENERAL_DEATH_CAUSES = [
	'execution',
	'demon',
	'other',
	'exile'
] as const satisfies readonly DeathCause[];

/** A player, wherever they sit. */
export interface Seat {
	seatId: SeatId;
	playerName?: PlayerName;
	/** The character token in the grimoire for this player: what they were shown. */
	characterId?: CharacterId;
	/**
	 * Set whenever `characterId` is: defaulted from the character type, and always chosen
	 * by the Storyteller for a Traveller. Undefined only while the seat has no character.
	 */
	alignment?: Alignment;
	dead: boolean;
	/**
	 * At the table but not in play yet (Trevor, 2026-10-31): a Traveller who arrives mid-game
	 * sits down before the night they join at. Such a seat counts for nothing (votes, the alive
	 * count, nominations, the game's end) until it comes into play, by hand or when the next
	 * night starts. Absent once in play.
	 */
	notInPlay?: true;
	/** Sat down once the game had started; how late players are treated is the game's (`latePlayers`). */
	late?: true;
	/**
	 * Dealt a character that no one plays (a rule's `seats`: The Ballad of Seat 7,
	 * https://beardytas.com/garden-of-djinn/the-ballad-of-seat-7/): the Storyteller makes its
	 * choices. Any seat, at any player count (Trevor, 2026-11-12). Absent for a played seat.
	 */
	noPlayer?: true;
	/** How the player died, if the Storyteller recorded it. Only set while `dead`. */
	deathCause?: DeathCause;
	/**
	 * Their ability was not working when they died (drunk or poisoned), so an ability that
	 * acts on dying gives nothing (https://wiki.bloodontheclocktower.com/Banshee, a poisoned
	 * Banshee killed by the Demon). Only set while `dead`.
	 */
	impairedAtDeath?: true;
	/** True once a dead player has used their vote. */
	ghostVoteUsed: boolean;
	/**
	 * Vote tokens dead players gave this player, not yet used (`GiveVoteToken`, for a character
	 * that needs one to vote: the Beggar). Absent while none.
	 */
	voteTokens?: number;
	/**
	 * The game's own numbers for this player (its `playerStats` part: lives, money), by the stat's
	 * id. Holds only those changed since the start; read them with `statOf` (player-stats.ts).
	 */
	stats?: Readonly<Record<string, number>>;
	/** At most one override per field. */
	overrides: SeatOverride[];
	/**
	 * The Storyteller's private notes about this player (Trevor, 2026-10-16), e.g. the
	 * Mezepheles' word or the Amnesiac's ability: titled, several per player like the game's
	 * own notes (Trevor, 2026-10-26), oldest first. Never in the public projection. Absent
	 * until one is written.
	 */
	notes?: GameNote[];
	/**
	 * The frame the player picked for their token on their own phone (L4), carried with their
	 * avatar. Undefined shows the board's default frame. Purely decorative.
	 */
	frame?: FrameId;
	/**
	 * The picture the player picked on their own phone (plan R6), shown on their seat token.
	 * Undefined shows none. Purely decorative.
	 */
	avatar?: AvatarId;
	reminders: ReminderInstance[];
	/**
	 * Abilities this player has besides their own character's, each given by another
	 * character's `givesAbility` rule (the Boffin's good ability on the Demon,
	 * https://wiki.bloodontheclocktower.com/Boffin). At most one per giver. Absent while none.
	 */
	abilities?: HeldAbility[];
	/**
	 * Abilities the Storyteller gave this player as free text, with no character (M34). Shown
	 * only: they never wake, never count as anyone's ability and have no rules effect. Absent
	 * while none.
	 */
	customAbilities?: string[];
	/**
	 * The character whose ability gave this player their current character (the Pit-Hag's
	 * change, `AssignCharacter.by`), with the alignment they had then. A jinx may hang on it:
	 * an evil player the Pit-Hag turns into the Goon can't turn good by the Goon's ability
	 * (https://wiki.bloodontheclocktower.com/Pit-Hag#Related_Jinxes). Absent once their
	 * character changes any other way, and for a character given by hand.
	 */
	changedBy?: { via: CharacterId; alignment?: Alignment };
}

/**
 * An ability the Storyteller gives a player without changing their character (`GiveAbility`):
 * a character's, held as `Seat.abilities`, or free text, kept in `Seat.customAbilities`.
 */
export type GivenAbility = HeldAbility | { text: string };

/**
 * An ability a player holds without its token: whose it is, and which character gave it. With
 * no `via` it is the Storyteller's own call (given by hand), and always counts.
 */
export interface HeldAbility {
	characterId: CharacterId;
	via?: CharacterId;
}

/**
 * One tile in the bag. `shows` is the character the player sees when they draw it;
 * `grimoire` is the character token that goes in front of their seat in the grimoire.
 * The Drunk is a tile that shows a Townsfolk, puts that Townsfolk in the grimoire, and
 * places "Is The Drunk"; a Lunatic tile shows the Demon and puts the Lunatic in the
 * grimoire.
 */
export interface Tile {
	tileId: TileId;
	shows: CharacterId;
	grimoire: CharacterId;
	/** Reminder tokens placed on the drawing player's seat when the draw is confirmed. */
	reminders: Reminder[];
	/** Set while a player holds the tile (drawn) and after the draw is confirmed. */
	drawnBySeat?: SeatId;
	confirmed: boolean;
}

/** The bag is persisted, so backing out of the draw never loses it. */
export interface Bag {
	tiles: Record<TileId, Tile>;
	/** Tiles still in the bag, in draw order. */
	order: TileId[];
	/** Travellers drawn from the bag get their alignment when the draw is confirmed, or later. */
	includeTravellers: boolean;
	/**
	 * "Is The …" reminders for characters in play with no tile (the Drunk, the Marionette):
	 * the Storyteller puts them on a player once the tokens come back (Trevor, 2026-10-16).
	 * Also the setup tokens of a character picked but never dealt (Ultimate Werewolf's Charm).
	 * Absent in games saved before this existed, which is the same as none.
	 */
	unseated?: Reminder[];
}

/**
 * The Storyteller's answer to a private guess at a player's own ability (the Amnesiac's,
 * https://wiki.bloodontheclocktower.com/Amnesiac): very wrong, on the right track, very close,
 * or spot on.
 */
export const GUESS_ANSWERS = ['cold', 'warm', 'hot', 'bingo'] as const;
export type GuessAnswer = (typeof GUESS_ANSWERS)[number];

/** A public guess of one player's character (the Juggler's, for example). */
export interface CharacterGuess {
	seatId: SeatId;
	characterId: CharacterId;
}

/**
 * One thing the Storyteller logged since the last "New day" (Trevor, 2026-10-15: the log is
 * cleared by hand, never by the night order, because the app does not track day or night):
 * - `nomination`: who nominated whom, and who voted once recorded (`votes`). `chosen`: the
 *   player the nominee chose because a character in play says so (the Big Wig's speaker,
 *   https://wiki.bloodontheclocktower.com/Big_Wig).
 * - `execution`: the player was executed (and marked dead by execution if they were alive).
 * - `storyteller-nomination` / `storyteller-execution`: a player nominated the Storyteller,
 *   and the Storyteller was executed. Any living player may, and the game ends: good wins if
 *   a character in play says so (the Atheist), otherwise evil
 *   (https://wiki.bloodontheclocktower.com/Atheist).
 * - `exile`: a Traveller was exiled (and marked dead by exile if alive). Exile is not an
 *   execution: abilities about executions ignore it
 *   (https://wiki.bloodontheclocktower.com/Exile).
 * - `ability`: a character used its ability; `reminderId` is the "No Ability" token placed,
 *   and `on` the player the use was about (whom the Slayer chose, the Virgin's nominator).
 * - `note`: the Storyteller's free text about a character (a Gossip statement, the Artist's
 *   question, what the Savant was told), with structured `guesses` for the Juggler.
 * - `info`: what a waking character was shown, with the reminder tokens it placed, and
 *   whether it worked abnormally (for the Mathematician).
 * - `spoke`: the Storyteller spoke for a seat no one plays (`Seat.noPlayer`), privately or
 *   publicly when the rule tells the two apart (The Ballad of Seat 7's A Terrifying Whisper).
 * - `seat-vote`: the Storyteller added the vote of a seat no one plays to a nomination (The
 *   Ballad of Seat 7's Seats Rise Up), spending its ghost vote while it is dead.
 * - `wish`: a wish a character's player made (its `wish` rule: the Wizard's,
 *   https://wiki.bloodontheclocktower.com/Wizard), granted or declined, with the price and the
 *   clue the Storyteller set, and a standard `effect` the app knows, when they chose one.
 */
export type DayEntry =
	| {
			kind: 'nomination';
			entryId: DayEntryId;
			/** Left out when the Storyteller nominated (`storytellerNominates`, the Bishop). */
			nominator?: SeatId;
			nominee: SeatId;
			chosen?: SeatId;
			/** Who voted, when the Storyteller recorded it (`RecordVotes`, M9a). */
			votes?: NominationVotes;
	  }
	| {
			kind: 'execution';
			entryId: DayEntryId;
			seatId: SeatId;
			died: boolean;
			/**
			 * Executed and does not die (Trevor, 2026-10-23): the ability that saved them, or no
			 * `characterId` for the Storyteller's "can't die" override. Absent when they died or
			 * were already dead.
			 */
			savedBy?: { characterId?: CharacterId; seatId?: SeatId };
			/**
			 * Executed whatever the vote, by an ability (`executionOutcome`: the Judge's forced
			 * pass, the Vizier's execute now), and the seat whose ability it was, when known.
			 */
			forcedBy?: { characterId: CharacterId; seatId?: SeatId };
			/**
			 * The players alive just before it, in seating order, so a rule checked at that
			 * moment reads them (a jinx's `when` on a game end, M44). Absent on executions
			 * logged before it was recorded: those rules read the board as it is.
			 */
			alive?: SeatId[];
	  }
	/**
	 * An execution that failed (`executionOutcome`): the player was about to be executed and
	 * was not, nor did they die (only evil voted while the Legion's ability worked; the
	 * Judge's forced fail). `by` is the character whose ability failed it, and its seat when
	 * known. Not an execution: the day may still have one.
	 */
	| {
			kind: 'execution-failed';
			entryId: DayEntryId;
			seatId: SeatId;
			by: { characterId: CharacterId; seatId?: SeatId };
	  }
	| { kind: 'storyteller-nomination'; entryId: DayEntryId; nominator: SeatId }
	| { kind: 'storyteller-execution'; entryId: DayEntryId }
	| {
			kind: 'exile';
			entryId: DayEntryId;
			seatId: SeatId;
			died: boolean;
			/**
			 * Exiled and does not die: the ability that saved them (the Tea Lady's, or the
			 * Deviant the Storyteller found funny), or no `characterId` for the Storyteller's
			 * "can't die" override. Absent when they died or were already dead.
			 */
			savedBy?: { characterId?: CharacterId; seatId?: SeatId };
	  }
	| {
			kind: 'ability';
			entryId: DayEntryId;
			seatId: SeatId;
			characterId: CharacterId;
			reminderId?: ReminderId;
			on?: SeatId;
			/**
			 * Whether the vote the ability called passed (`dayUse.vote`: every living good
			 * player joined the Cult Leader's cult). Absent for any other use.
			 */
			passed?: boolean;
			/**
			 * The character whose ability this use stopped, by a jinx with it (`ability-stopped`:
			 * the Mayor stopping the riot). Absent for any other use.
			 */
			stops?: CharacterId;
			/**
			 * A use beyond the first by a player acting twice today (the Barista's Acts Twice,
			 * https://wiki.bloodontheclocktower.com/Barista: the Klutz "must choose two players").
			 */
			again?: true;
	  }
	| {
			kind: 'note';
			entryId: DayEntryId;
			characterId: CharacterId;
			seatId?: SeatId;
			text: string;
			guesses?: CharacterGuess[];
			/** For a statement (the Gossip's): whether it is true, as the Storyteller marked it. */
			holds?: boolean;
			/** For a guess at the player's own ability (the Amnesiac's): the Storyteller's answer. */
			answer?: GuessAnswer;
			/**
			 * The Storyteller's answer in their own words when no `answer` fits ("Lukewarm":
			 * Trevor, 2026-10-31, the answers are a range). Never set with `answer`.
			 */
			customAnswer?: string;
			/**
			 * Written during the night for the day it ends with (the Savant's information, set
			 * before Dawn: Trevor, 2026-11-06). New day keeps it in that day's log.
			 */
			forComingDay?: true;
	  }
	| {
			kind: 'info';
			entryId: DayEntryId;
			seatId: SeatId;
			characterId: CharacterId;
			text: string;
			reminderIds: ReminderId[];
			/** Set when the info or ability worked abnormally because of another character. */
			abnormal?: AbnormalCause[];
	  }
	| { kind: 'spoke'; entryId: DayEntryId; seatId: SeatId; how?: SpokeHow }
	| { kind: 'seat-vote'; entryId: DayEntryId; seatId: SeatId; ghostVote?: true }
	| {
			kind: 'wish';
			entryId: DayEntryId;
			seatId: SeatId;
			characterId: CharacterId;
			text: string;
			granted: boolean;
			price?: string;
			clue?: string;
			effect?: WishEffect;
	  };

/** How the Storyteller spoke for a seat no one plays, when the rule tells them apart. */
export const SPOKE_HOWS = ['private', 'public'] as const;
export type SpokeHow = (typeof SPOKE_HOWS)[number];

/**
 * A granted wish's effect the app knows and acts on, the Storyteller's pick (they decide what
 * a wish does: https://wiki.bloodontheclocktower.com/Wizard):
 * - `good-drunk`: every good player is drunk for the rest of the game.
 */
export const WISH_EFFECTS = ['good-drunk'] as const;
export type WishEffect = (typeof WISH_EFFECTS)[number];

/**
 * The two Storytellers of a rule character's `twoStorytellers` rule (the Knaves,
 * https://wiki.bloodontheclocktower.com/Knaves): their names, which one lies (0 or 1, absent
 * until decided), and whether they have switched.
 */
export interface StorytellerPair {
	/** Empty names mean "Storyteller 1" and "Storyteller 2". */
	names?: [string, string];
	liar?: 0 | 1;
	switched?: true;
}

export type DayEntryKind = DayEntry['kind'];

/**
 * A nomination's recorded votes (`RecordVotes`): `voters` raised their hand, in seat order.
 * `ghostVotes`: dead voters whose one ghost vote this record spent; `tokens`: voters who used
 * a vote token they were given (the Beggar's). Both are given back when the record changes
 * or is removed. Each vote counts as `voteWorth` (`rules/day/vote-weights.ts`) says.
 */
export interface NominationVotes {
	voters: SeatId[];
	ghostVotes?: SeatId[];
	tokens?: SeatId[];
	/** What the votes added up to, when a voter's counted for more or less than one. */
	count?: number;
	/** The votes the first nominee needed as they were counted; the living change later. */
	needed?: number;
	/**
	 * Cast while votes were secret (`votesSecret`), so players looking back never read them. Kept
	 * with the vote: whoever made votes secret may be dead by then.
	 */
	secret?: true;
}

/**
 * Why an ability worked abnormally, for the Mathematician
 * (https://wiki.bloodontheclocktower.com/Mathematician): the player was drunk or poisoned or
 * had no ability, a Vortox made the info false, a player registered as something else, a
 * protection stopped a death, or something else the Storyteller noted. `characterId` and
 * `seatId` name the other character responsible, when known.
 */
export type AbnormalReason =
	'drunk' | 'poisoned' | 'no-ability' | 'false-info' | 'registration' | 'protected' | 'other';

export const ABNORMAL_REASONS = [
	'drunk',
	'poisoned',
	'no-ability',
	'false-info',
	'registration',
	'protected',
	'other'
] as const satisfies readonly AbnormalReason[];

export interface AbnormalCause {
	reason: AbnormalReason;
	characterId?: CharacterId;
	seatId?: SeatId;
}

/**
 * One character's count today (`dayTally`), and the players its ability killed since this day
 * began, by day or the night after it, in the order they died.
 */
export interface DayTallyLog {
	count: number;
	deaths?: SeatId[];
}

/** The day log: everything logged since the last "New day". */
export interface DayLog {
	entries: DayEntry[];
	/**
	 * Today's yes-or-no facts as the Storyteller marked them (whether the Demon voted, whether
	 * a Minion nominated: `DAY_MARKS`), for the characters that learn them at night. A fact is
	 * missing until marked. Recorded votes are on each nomination (`votes`).
	 */
	marks?: Partial<Record<DayMark, boolean>>;
	/**
	 * Today's counts the Storyteller keeps (`dayTally`: how often the Yaggababble said its
	 * phrase), by character. Absent while none.
	 */
	tallies?: Record<CharacterId, DayTallyLog>;
	/**
	 * Which of two Storytellers (`Game.storytellerPair`) each player went to for their
	 * information today, by seat. Absent while none.
	 */
	visits?: Record<SeatId, 0 | 1>;
	/**
	 * How many times two players swapped seats since this day began (the Matron's swaps,
	 * `seatSwapsPerDay`), counted from each `SeatsSwapped` after the first dawn. Absent while
	 * none.
	 */
	swaps?: number;
	/** When "New day" closed this log (milliseconds since the epoch); only on past days. */
	closedAt?: number;
}

/**
 * One of the Storyteller's notes on the game (Trevor, 2026-10-23: "allow for multiple notes,
 * each gets a title", as the player's notebook does), or on one player (`Seat.notes`).
 */
export interface GameNote {
	noteId: string;
	/** Empty until the Storyteller names it. */
	title: string;
	text: string;
	/** The list shows the title only; the text shows when the note is opened. */
	hidden: boolean;
}

/**
 * What a player who believes they are the Demon is shown, so it stays the same from night to
 * night (https://wiki.bloodontheclocktower.com/Lunatic: "point to any players" as Minions).
 */
export interface FakeEvilInfo {
	/** The players pointed at as their Minions. */
	minions: SeatId[];
	/** Another player they are told is the Lunatic, as a real Demon would be. */
	decoy?: SeatId;
	/** Whom that decoy "chose" last, shown as a real Lunatic's targets would be. */
	decoyChose?: SeatId[];
}

export interface Game {
	gameId: GameId;
	/** Milliseconds since the epoch. */
	createdAt: number;
	script: Script;
	seats: Record<SeatId, Seat>;
	/** Clockwise seating order. Swapping seats (the Matron) reorders this only. */
	seating: SeatId[];
	/**
	 * The special rules in play (M103), whole files, in the order added: the Fabled and Loric
	 * (`ruleCharacterIds`), and any other rule, each added or removed at any time. Absent while
	 * none.
	 */
	rules?: GameRule[];
	/**
	 * Abilities the Storyteller holds, each given by a character's `givesAbility` rule (the
	 * Plague Doctor's Minion, https://wiki.bloodontheclocktower.com/Plague_Doctor), shown on
	 * the board with the Fabled and Loric (Trevor, 2026-10-30). At most one per giver.
	 * Absent while none.
	 */
	storytellerAbilities?: Required<HeldAbility>[];
	/**
	 * The players reborn as Travellers after dying, in the order they died (the Hindu's first
	 * four, https://wiki.bloodontheclocktower.com/Hindu). Absent while none.
	 */
	reincarnated?: SeatId[];
	/**
	 * The characters whose optional rule from their wiki page this game plays with, chosen at
	 * the start (Trevor, 2026-10-30): their rules are `rulesIn`. Absent while none.
	 */
	optionalRules?: CharacterId[];
	/**
	 * Reminders held by a Fabled or Loric in play, by its id (Trevor, 2026-10-17); removing the
	 * character takes its reminders away.
	 */
	ruleReminders: Record<CharacterId, ReminderInstance[]>;
	/**
	 * Reminders on the board that belong to no seat (Trevor, 2026-10-17: a reminder put down
	 * anywhere "would not be assigned to a character, because we wouldn't be able to tell who
	 * had it"). Where each one sits is the device's own.
	 */
	looseReminders: ReminderInstance[];
	/** The bank's reusable ∞ tokens (plan B9), in the order made. */
	genericTokens: GenericToken[];
	/** Demon bluffs; more than one set when more than one player gets bluffs. */
	bluffs: CharacterId[][];
	/**
	 * Names the Storyteller gave bluff sets, by position (Trevor, 2026-10-17); an empty or
	 * missing name means the set's default.
	 */
	bluffNames: string[];
	/**
	 * The world the Storyteller shows a player who believes they are the Demon (the Lunatic),
	 * by that player's seat (Trevor, 2026-10-29). Private: never in the public projection.
	 */
	fakeEvilInfo: Record<SeatId, FakeEvilInfo>;
	bag?: Bag;
	/** The Storyteller's changes to the night order, applied in this order. */
	nightOrderOverrides: NightStepOverride[];
	/** The Storyteller's changes to the pre-day reminders, applied in this order. */
	dayReminderOverrides: DayReminderOverride[];
	/**
	 * Values the Storyteller chose during prep, by `prepValueKey` ("yaggababble.phrase").
	 * Private: never in the public projection. Absent until one is set.
	 */
	prepValues?: Record<string, string>;
	/**
	 * Seats the Storyteller pretends are Minions or a Demon while a character whose rules allow
	 * it is in play (`pretendTeam`, the Atheist), by the character pretended (`SetPretend`, M26).
	 * Private: never in the public projection. Absent until one is set.
	 */
	pretend?: Record<SeatId, CharacterId>;
	/**
	 * The Storyteller's titled notes on the game as a whole (Trevor, 2026-10-19; several since
	 * 2026-10-23, like a player's notebook), beside each seat's own notes, oldest first.
	 * Private: never in the public projection. Absent until one is written.
	 */
	notes?: GameNote[];
	/** The current day log, since the last "New day". */
	today: DayLog;
	/** Earlier day logs, oldest first, closed by "New day". */
	pastDays: DayLog[];
	/**
	 * Who runs the game, shown to players (Trevor, 2026-10-19). Absent when the Storyteller
	 * gave none.
	 */
	storytellerName?: string;
	/** The two Storytellers, while a `twoStorytellers` rule character is set up. Absent until set. */
	storytellerPair?: StorytellerPair;
}
