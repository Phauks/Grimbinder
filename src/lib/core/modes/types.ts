/**
 * Game modes: community formats that change fundamental parts of a game (Trevor,
 * 2026-10-17). A mode is plain data in this format, so the app can show every section of it
 * (Inspect) and anyone can write one: a mode lists only the setup sections it changes, and
 * every section it leaves out stays standard. Each section's shape, and so its type here, is
 * its spec in `setup-spec.ts`.
 */
import type { HeldFile } from './held-files.ts';
import type { CharacterRules } from '#lib/core/data/character-rules.ts';
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import type { GameBackground } from '#lib/core/backgrounds/background-file.ts';
import type { MadeFonts } from '#lib/core/data/fonts.ts';
import type { NightParts } from '#lib/core/data/ruleset/read-night.ts';
import type { AskParts } from '#lib/core/data/ruleset/read-ask.ts';
import type { BluffParts } from '#lib/core/data/ruleset/read-bluff.ts';
import type { QuickParts } from '#lib/core/data/ruleset/read-quick.ts';
import type { RoomsParts } from '#lib/core/data/ruleset/read-rooms.ts';
import type { TrickParts } from '#lib/core/data/ruleset/read-trick.ts';
import type { PlaceParts } from '#lib/core/data/ruleset/read-place.ts';
import type { WordParts } from '#lib/core/data/ruleset/read-word.ts';
import type { GameParts } from '#lib/core/data/ruleset/types.ts';
import type { RuleToken } from '#lib/core/model/game-rule.ts';
import type { GameContents } from './game-contents.ts';
import type { GameVersion } from './games.ts';
import type { CAMPAIGN_ENDS, LinkValue, SectionValue } from './setup-spec.ts';

/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const GAME_MODE_FORMAT = 2;

/** A page a mode or one of its sections comes from. */
export type SourceLink = LinkValue;

/** Every part a mode can change, in the order Inspect shows them. */
export const MODE_SECTIONS = [
	'pool',
	'restricted',
	'counts',
	'setupModifiers',
	'assignment',
	'duplicates',
	'forced',
	'ruleChanges',
	'information',
	'bluffs',
	'daySteps',
	'winConditions',
	'towns',
	'participants',
	'betweenGames'
] as const;
export type ModeSection = (typeof MODE_SECTIONS)[number];

/** Each section's value, as its spec reads it (`setup-spec.ts`). */
export type PoolRule = SectionValue<'pool'>;
export type Restrictions = SectionValue<'restricted'>;
export type CountsRule = SectionValue<'counts'>;
export type SetupModifiersRule = SectionValue<'setupModifiers'>;
export type AssignmentRule = SectionValue<'assignment'>;
export type DuplicatesRule = SectionValue<'duplicates'>;
export type ForcedRule = SectionValue<'forced'>;
export type LinkedRule = SectionValue<'ruleChanges'>[number];
export type BluffsRule = SectionValue<'bluffs'>;
export type DayStep = SectionValue<'daySteps'>[number];
export type WinRule = SectionValue<'winConditions'>;
export type TownsRule = SectionValue<'towns'>;
export type ParticipantsRule = SectionValue<'participants'>;
export type BetweenGamesRule = SectionValue<'betweenGames'>;
export type TravellersRule = SectionValue<'travellers'>;
export type SeatsRule = SectionValue<'seats'>;
export type DeathsRule = SectionValue<'deaths'>;

export type { RuleToken };

export type CampaignEnd = (typeof CAMPAIGN_ENDS)[number];

/**
 * Every section a file can set (Trevor, 2026-11-01: one format for game modes and special
 * rules), each optional: a section left out stays standard.
 */
export type ModeSetup = { -readonly [K in FileSection]?: SectionValue<K> };

export interface GameMode {
	/** Absent in files written before special rules existed (Trevor, 2026-10-18). */
	kind?: 'game-mode';
	/** Left out of files written since 2026-12-25: `revision` says how to read one. */
	format?: typeof GAME_MODE_FORMAT;
	/** Lower-case letters, digits and dashes; unique among modes. */
	id: string;
	/** The name its community uses. */
	name: string;
	/**
	 * The games it is written for, each at the version of the game's rules it was checked
	 * against (`games.ts`). New game offers it only for these games.
	 */
	games: GameVersion[];
	/** Other names it goes by (searched, shown in Inspect). */
	aliases?: string[];
	/**
	 * Where its rules come from, the rules page first. Empty for a mode no page describes
	 * (Trevor, 2026-10-19: his own notes are not a source).
	 */
	sources: SourceLink[];
	/**
	 * Who made the mode, each linked to a page that names them as its author (Trevor,
	 * 2026-10-18: no author unless properly attributed). Thanks and testers are not authors.
	 */
	authors?: SourceLink[];
	/**
	 * A short description of how the mode plays, shown on New game and in Inspect. Trevor
	 * asked for one per mode (2026-10-18); the built-in ones are our own wording, not the
	 * sources', which are linked.
	 */
	about?: string;
	/** Parts no source confirms; Inspect marks them. */
	unconfirmed?: FileSection[];
	/** Modes and rules this one can't sensibly be played with; choosing both warns. */
	conflictsWith?: { modes?: string[]; rules?: string[] };
	setup: ModeSetup;
	/**
	 * The parts of its game the mode changes, each whole (Trevor, 2026-12-17: games and modes
	 * "are the same"). A game started in the mode plays them over the game's own (`modeScript`).
	 */
	game?: Partial<GameParts>;
	/** What the mode does in play, as a rules block (`FileRules`). */
	rules?: FileRules;
}

/**
 * Special rules (Trevor, 2026-10-18: "Yes, split"): a game has one game mode, and any number
 * of special rules on top. Since 2026-11-01 (Trevor: one format, auto-labelled) both are one
 * format, and a file's parts say which it is (`fileKind`): one that sets a whole-game part
 * (`WHOLE_GAME_SECTIONS`, or a pool other than the script) is a game mode, any other a special
 * rule, so several rules can stack. The World Cup 2025 scripts carry their rule this way, as Bootlegger lines
 * (https://botc-script-viewer.sthom.kiwi/wc25/). Design:
 * /mnt/project-files/world-cup-rules/format-design.md.
 */
export const SPECIAL_RULE_FORMAT = 2;

/** The game mode parts a special rule may also set: the ones that add to a game. */
export const STACKING_SECTIONS = [
	'pool',
	'restricted',
	'setupModifiers',
	'duplicates',
	'forced',
	'ruleChanges',
	'information',
	'bluffs',
	'daySteps',
	'winConditions',
	'participants'
] as const satisfies readonly ModeSection[];
export type StackingSection = (typeof STACKING_SECTIONS)[number];

/** Parts only a special rule sets, in the order Inspect shows them. */
export const RULE_ONLY_SECTIONS = [
	'text',
	'travellers',
	'seats',
	'deaths',
	'privateMessages'
] as const;
export type RuleOnlySection = (typeof RULE_ONLY_SECTIONS)[number];

/** Every part a special rule can set. */
export const RULE_SECTIONS = [...STACKING_SECTIONS, ...RULE_ONLY_SECTIONS] as const;
export type RuleSection = (typeof RULE_SECTIONS)[number];

/** Every part any file can set: the game mode parts, then the rule parts. */
export const FILE_SECTIONS = [...MODE_SECTIONS, ...RULE_ONLY_SECTIONS] as const;
export type FileSection = (typeof FILE_SECTIONS)[number];

/**
 * Parts that make a file a game mode: each sets up or deals the whole game, so a game has one
 * answer for it. A pool other than the script (or the script plus hidden characters) does too.
 */
export const WHOLE_GAME_SECTIONS = [
	'counts',
	'assignment',
	'towns',
	'betweenGames'
] as const satisfies readonly ModeSection[];
export type WholeGameSection = (typeof WHOLE_GAME_SECTIONS)[number];

/**
 * What a file does in play, as a rules block (M61e, Trevor 2026-11-06: "build modes from rule
 * parts"): the same parts a character's block has (`data/parts/`), read by the same reader, so
 * a mode or rule is a rule source like a Fabled or Loric (`rules/rule-sources.ts`). Count changes are
 * `setupModifier`, who the Demon attacks `demonAttack.target`, who keeps an ability
 * `deadKeepAbilities`, extra night wakes `nightWakes`, and what a nomination sets off
 * `onNominated`.
 */
export type FileRules = CharacterRules;

/** A special rule's pool can only add to the script. */
export type RuleSetup = Omit<Pick<ModeSetup, RuleSection>, 'pool'> & {
	pool?: Extract<PoolRule, { kind: 'script-plus-hidden' }>;
};

/** A game mode with its special rules folded in (`combineRules`). */
export type CombinedSetup = ModeSetup;

/** One of a rule's own switches (`switches.ts`): what its file becomes with it on. */
export interface RuleSwitch {
	/** Lower-case letters, digits and dashes; unique in its rule. */
	id: string;
	/** What the switch says beside it. */
	name: string;
	/** On until switched off; left out, off. */
	default?: boolean;
	/** Fields it replaces, laid out as the file has them. */
	set?: SwitchedParts;
	/** Entries it puts at the end of the file's lists, laid out as the file has them. */
	add?: SwitchedParts;
}

export interface SwitchedParts {
	setup?: Record<string, unknown>;
	rules?: Record<string, unknown>;
}

export interface SpecialRule {
	/** Set by the parser from the file's parts (`fileKind`); a file need not say it. */
	kind: 'special-rule';
	/** Left out of files written since 2026-12-25: `revision` says how to read one. */
	format?: typeof SPECIAL_RULE_FORMAT;
	/** Lower-case letters, digits and dashes; unique among special rules. */
	id: string;
	name: string;
	/** The games it is written for, each at a version, as a mode's are. */
	games: GameVersion[];
	aliases?: string[];
	/** Where the rule comes from; empty only for a script's own rule, which is the script. */
	sources: SourceLink[];
	authors?: SourceLink[];
	about?: string;
	unconfirmed?: RuleSection[];
	/** Modes and rules this one can't sensibly be played with; choosing both warns. */
	conflictsWith?: { modes?: string[]; rules?: string[] };
	setup: RuleSetup;
	/** What the rule does in play, as a rules block (`FileRules`). */
	rules?: FileRules;
	/**
	 * The rule group it belongs to (M103, Trevor 2026-12-18: Fabled and Loric become rule files):
	 * the id of a type each game it names runs as a rule (`role: 'rule'`), such as Blood on the
	 * Clocktower's `fabled` or `loric`. A rule with no group is a plain special rule.
	 */
	group?: string;
	/** How the rule shows as a token on the board, as a Fabled or Loric does (`rule-token.ts`). */
	token?: RuleToken;
	/** Choices the Storyteller makes about it, each a switch under the rule (`switches.ts`). */
	switches?: RuleSwitch[];
}

/** What every whole game's file starts with, whichever way it is played. */
interface GameFileHeader {
	kind: 'game';
	/** Left out of files written since 2026-12-25: `revision` says how to read one. */
	format?: typeof GAME_MODE_FORMAT;
	id: string;
	name: string;
	aliases?: string[];
	sources: SourceLink[];
	authors?: SourceLink[];
	/** The Helper, an AI, wrote some of it, which Publish says. */
	ai?: boolean;
	/** Made from a Tabletop Simulator table, so its pictures may be someone else's: never printed. */
	imported?: boolean;
	about?: string;
	/** Goes up with every change to the game; a mode names the version it was written for. */
	version: number;
	/** The oldest version whose modes and special rules still fit; none, only this one's. */
	fitsFrom?: number;
	/** Where New game lists it, in the author's own words (`readCategories`). */
	categories?: string[];
}

/**
 * A whole game of one's own, made in the Game designer (Trevor, 2026-12-17: games and modes "are
 * the same", one builder for both): the same header as a mode, its version, and every part of
 * the game (`data/ruleset/parts/`), and what it holds: its characters, scripts and info token
 * cards (`game-contents.ts`), its modes and rules (`held-files.ts`). It may also set setup sections and a rules block, as a mode does.
 * The app labels a file a game when it sets `game` and names no game it changes (`fileKind`).
 */
export interface GameFile extends GameFileHeader, GameContents {
	/** The fonts it shows in, by part (`data/fonts.ts`); a script's own win. */
	fonts?: MadeFonts;
	/** The background its board shows where nobody has chosen one (M201). */
	background?: GameBackground;
	unconfirmed?: FileSection[];
	game: GameParts;
	setup: ModeSetup;
	rules?: FileRules;
	/** The game modes and special rules it comes with, listed for it on New game. */
	modesAndRules?: HeldFile[];
}

/**
 * A whole game of elections (Trevor, 2026-12-22: "Election games first" of every game in one
 * format): the same header, and the parts an election game has. It is dealt and run by the app,
 * so it has no setup sections or rules block for a Storyteller to run.
 */
export interface ElectionFile extends GameFileHeader {
	game: ElectionParts;
}

/** A whole one night game: as a game of elections, with the parts a one night game has. */
export interface NightFile extends GameFileHeader {
	game: NightParts;
}

/** A whole secret word game: as the others, with the parts a secret word game has. */
export interface WordFile extends GameFileHeader {
	game: WordParts;
}

/** A whole secret word game of questions: as the others, with the parts one has. */
export interface AskFile extends GameFileHeader {
	game: AskParts;
}

/** A whole secret word game of places: as the others, with the parts one has. */
export interface PlaceFile extends GameFileHeader {
	game: PlaceParts;
}

/** A whole game of made-up answers: as the others, with the parts one has. */
export interface BluffFile extends GameFileHeader {
	game: BluffParts;
}

/** A whole quick guessing game: as the others, with the parts one has. */
export interface QuickFile extends GameFileHeader {
	game: QuickParts;
}

/** A whole game of two rooms: as the others, with the parts one has. */
export interface RoomsFile extends GameFileHeader {
	game: RoomsParts;
}

/** A whole trick-taking card game: as the others, with the parts one has. */
export interface TrickFile extends GameFileHeader {
	game: TrickParts;
}

/** A game the app runs itself, on a screen of its own, with nothing for a Storyteller to run. */
export type TableFile =
	| ElectionFile
	| NightFile
	| WordFile
	| AskFile
	| PlaceFile
	| BluffFile
	| QuickFile
	| RoomsFile
	| TrickFile;

/** A whole game's file, whichever way it is played. */
export type AnyGameFile = GameFile | TableFile;
