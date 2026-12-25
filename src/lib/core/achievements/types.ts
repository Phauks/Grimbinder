/**
 * Achievements (plan A1, Trevor 2026-10-27): what a person earns from the games they took part
 * in. They come from the Workshop, a set for one game per item (Trevor, 2026-12-18: "move
 * achievements into their own workshop item class"), and earn nothing but themselves: no
 * laurel, no points (Trevor, 2026-12-18: "achievements from the workshop don't unlock anything,
 * they just give you the achievement and let you display that achievement on your profile").
 *
 * No achievement may need a player to do something in a game (Trevor, 2026-10-27): a check
 * reads only the characters and alignments a player was given (every one they held, not just
 * the first), whether their team won, and facts about the whole game; never what their seat did
 * (nominations, votes, claims, ability uses, their own death). The shape of `Check` keeps it so:
 * there is no way to write such a rule. A set is data read by these fixed checks, never code.
 */
import type { Alignment, CharacterId } from '#lib/core/data/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import type { RecordCharacter } from '#lib/core/stats/index.ts';

/** Facts about a whole game; every one given must hold. */
export interface GameFacts {
	/** A rule character (a Fabled or Loric in Clocktower) in play at the end. */
	ruleCharacter?: CharacterId;
	/** A character any seat had, at the first Dawn or at the end. */
	characterInPlay?: CharacterId;
	/** How the game ended, as its record names it (`demon-dead`, `character:saint`). */
	endReason?: string;
	/** Exactly 3 players alive at some point (`GameRecord.finalThree`). */
	finalThree?: true;
	/** Players, not counting Travellers, at least this many. */
	minPlayers?: number;
	/** The game reached at least this day (0 is the first night). */
	minDays?: number;
}

/** What earns an achievement, in the words of its set's game. */
export type Check =
	/** The player's own seat had this character at any point from the first Dawn. */
	| { kind: 'playedAs'; character: CharacterId }
	/** The seat had a character of this type at any point; with `won`, and its team won. */
	| { kind: 'playedType'; type: string; won?: true }
	/** The seat was on this team (alignment) at any point; with `won`, and its team won. */
	| { kind: 'playedTeam'; team: Alignment; won?: true }
	/** Something changed the seat's character, or its alignment, during the game. */
	| { kind: 'changed'; what: 'character' | 'alignment' }
	/** The player took part in a game where these facts held. */
	| { kind: 'inGame'; where: GameFacts }
	/** This many games, optionally only those where the facts held. */
	| { kind: 'gamesPlayed'; count: number; as?: 'player' | 'storyteller'; where?: GameFacts };

export type CheckKind = Check['kind'];

export interface Achievement {
	/** Unique in its set; what a profile names it by, so it stays when the name changes. */
	id: string;
	name: string;
	/** The author's own line about it; the app writes how it is earned from `check`. */
	about?: string;
	/** A character of the set's game, drawn in its medallion. */
	character?: CharacterId;
	/**
	 * Its name and how it is earned stay secret until it's earned, unless the player reveals it
	 * (Trevor, 2026-12-24: "Allow achievements to be hidden (but players can choose to unhide)").
	 */
	hidden?: true;
	check: Check;
}

/** A Workshop achievements file: a set of achievements for one game. */
export interface AchievementSet {
	/** Unique on a device; what a profile names its achievements by. */
	id: string;
	name: string;
	author?: string;
	about?: string;
	/** The game (ruleset id) whose games count. */
	game: string;
	achievements: Achievement[];
}

/** What a set may ask of a game besides who won: the part a player's device keeps with it. */
export interface GameTold {
	/** Players, not counting Travellers. */
	players: number;
	finalThree: boolean;
	/** Fabled and Loric in play at the end. */
	ruleCharacters: CharacterId[];
	/** Characters known to have been in play, at the first Dawn or at the end. */
	inPlay: CharacterId[];
	/** This person's own seat; none when they were the Storyteller. */
	seat?: {
		/** Every character and alignment the seat had, in order. */
		held: RecordCharacter[];
		/** The types of those characters. */
		types: string[];
		/** The team it was on at the end. */
		team?: Alignment;
	};
}

/** One finished game as this person took part in it (`takenPart`). */
export interface TakenPart extends GameTold {
	gameId: GameId;
	/** The game's ruleset id. */
	game: string;
	/** Milliseconds since the epoch. */
	endedAt: number;
	winner?: Alignment;
	endReason?: string;
	/** The day it ended on (0 is the first night). */
	days: number;
}

export interface Earned {
	id: string;
	/** When the game that earned it ended (milliseconds since the epoch). */
	earnedAt: number;
}
