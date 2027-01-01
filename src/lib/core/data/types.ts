/**
 * Character data as published by The Pandemonium Institute in botc-release
 * (`resources/data/*.json`, `script-schema.json`), in the game's own terms.
 *
 * The one rename: TPI's files call the character type `team`; here it is `type`, because
 * alignment (good/evil) is the team (04-architecture.md §3).
 */
import type { ItemLanguages } from '#lib/core/workshop/languages/item-languages.ts';
import type { Credit } from './credits.ts';
import type { MadeFonts } from './fonts.ts';
import type { ImageColour } from './image-colour.ts';
import type { CharacterRules } from './character-rules.ts';
import type { JinxRules } from './jinx-rules.ts';
import type { Ruleset } from './ruleset/types.ts';

/**
 * A character type's id: one of Blood on the Clocktower's (`CHARACTER_TYPES`), or any a game's
 * `types` part names (Werewolf's Villagers could be `villager`). What a type does in a game is
 * its game file's to say (`ruleset/parts/types.ts`), never its id's.
 */
export type CharacterType = string;

/**
 * Blood on the Clocktower's character types, in TPI's order (`script-schema.json` →
 * `team.enum`): the ones official characters, their rules and jinxes name.
 */
export const CHARACTER_TYPES: readonly CharacterType[] = [
	'townsfolk',
	'outsider',
	'minion',
	'demon',
	'traveller',
	'fabled',
	'loric'
];

/**
 * A character type dealt from the bag. Each game has its own (`gameDealtTypes`); Blood on the
 * Clocktower's are `SEATED_TYPES`.
 */
export type SeatedType = CharacterType;

/** Blood on the Clocktower's character types dealt from the bag, the ones its rules name. */
export const SEATED_TYPES: readonly SeatedType[] = ['townsfolk', 'outsider', 'minion', 'demon'];

/**
 * Blood on the Clocktower's two alignments, the ones character rules name. A game may have
 * others (`ruleset/parts/alignments.ts`), such as a third team.
 */
export const ALIGNMENTS = ['good', 'evil'] as const;
export type GoodOrEvil = (typeof ALIGNMENTS)[number];
export const isGoodOrEvil = (alignment: Alignment | undefined): alignment is GoodOrEvil =>
	alignment === 'good' || alignment === 'evil';
/** An alignment: any id the game's alignments part names (good and evil in Clocktower). */
export type Alignment = string;
/** Whether a value from outside (a room message, a stored record) can be an alignment's id. */
export const isAlignmentId = (value: unknown): value is Alignment =>
	typeof value === 'string' && /^[\w-]{1,40}$/.test(value);

export type CharacterId = string;

/*
 * Character names, reminder token texts and player names are marked so the
 * `grim/names-as-badges` lint can tell them from other strings: wherever one reaches the
 * screen it must be a CharacterBadge, ReminderToken or PlayerBadge, never plain text
 * (Trevor, 2026-10-16 and 2026-10-24). The marks are type-only (no runtime cost) and
 * optional, so any string still fits either way.
 */
declare const characterNameMark: unique symbol;
declare const reminderLabelMark: unique symbol;
declare const playerNameMark: unique symbol;
/** Marks a character name; the lint looks for this interface by name. */
export interface CharacterNameMark {
	readonly [characterNameMark]?: true;
}
/** Marks a reminder token text; the lint looks for this interface by name. */
export interface ReminderLabelMark {
	readonly [reminderLabelMark]?: true;
}
/** Marks a player's name; the lint looks for this interface by name. */
export interface PlayerNameMark {
	readonly [playerNameMark]?: true;
}
/** A character's name, e.g. "Imp". Shown as a CharacterBadge. */
export type CharacterName = string & CharacterNameMark;
/** A reminder token's text, e.g. "Is The Drunk". Shown as a ReminderToken. */
export type ReminderLabel = string & ReminderLabelMark;
/**
 * A player's name, e.g. "Ana". Shown as a PlayerBadge, the pill under a seat's token
 * (Trevor, 2026-10-24: "wherever we invoke a player name, we should use the player name
 * badge that is on the grim").
 */
export type PlayerName = string & PlayerNameMark;

/** `special` vocabulary from `script-schema.json` (botc-release README, "special"). */
export const SPECIAL_TYPES = [
	'selection',
	'ability',
	'signal',
	'vote',
	'reveal',
	'player',
	'reminder'
] as const;
export type SpecialType = (typeof SPECIAL_TYPES)[number];

export const SPECIAL_NAMES = [
	'grimoire',
	'pointing',
	'ghost-votes',
	'distribute-roles',
	'bag-disabled',
	'bag-duplicate',
	'evil-duplicate',
	'good-duplicate',
	'multiplier',
	'hidden',
	'replace-character',
	'player',
	'card',
	'open-eyes',
	'public'
] as const;
export type SpecialName = (typeof SPECIAL_NAMES)[number];

export const SPECIAL_TIMES = [
	'pregame',
	'day',
	'night',
	'firstNight',
	'firstDay',
	'otherNight',
	'otherDay'
] as const;
export type SpecialTime = (typeof SPECIAL_TIMES)[number];

export const SPECIAL_GLOBALS = [
	'townsfolk',
	'outsider',
	'minion',
	'demon',
	'traveller',
	'dead'
] as const;
export type SpecialGlobal = (typeof SPECIAL_GLOBALS)[number];

/** A hook describing app behaviour a character needs (bag rules, vote changes, reveals...). */
export interface Special {
	type: SpecialType;
	name: SpecialName;
	value?: string | number;
	time?: SpecialTime;
	global?: SpecialGlobal;
}

/** A custom character's almanac, as plain text with one paragraph a line (`character-about.ts`). */
export interface CharacterAlmanac {
	overview?: string;
	howToRun?: string;
	examples?: string;
	tips?: string;
}

/** Who made a custom character, whose art it uses and the page it came from. */
export interface CharacterCredit {
	by?: string;
	art?: string;
	page?: string;
	/** Everyone who worked on it, with what each did (its Workshop item's credits). */
	people?: Credit[];
}

export interface Character {
	id: CharacterId;
	name: CharacterName;
	type: CharacterType;
	/**
	 * The game (ruleset id) this character comes with: one of its own characters, not
	 * custom (Trevor, 2026-12-17: "custom characters are simply those who are not bundled with the base
	 * game"). Set when a script's entry matches the game's own character exactly.
	 */
	game?: string;
	/**
	 * Read from the app's own copy of its game, for a script that names it by id alone. One a
	 * script writes out has none, even the same game's: its rules came with the script.
	 */
	comesWithApp?: true;
	ability: string;
	flavor?: string;
	/** True when the character changes setup (bracketed ability text). */
	setup: boolean;
	/** Reminder tokens placed by this character. Duplicates are meaningful (two of a token). */
	reminders: ReminderLabel[];
	/** Reminder tokens available whenever the character is on the script, even if not in play. */
	remindersGlobal: ReminderLabel[];
	/** Storyteller text for the first night; absent when the character does not act then. */
	firstNightReminder?: string;
	/** Storyteller text for other nights; absent when the character does not act then. */
	otherNightReminder?: string;
	special: Special[];
	/** Only from custom scripts: icon URL(s). Official characters use the synced icons. */
	image?: string | string[];
	/** Only from custom scripts: the colour its picture is shown in (`image-colour.ts`). */
	imageColour?: ImageColour;
	/** Only from custom scripts: numeric night positions (TPI's script format). */
	firstNight?: number;
	otherNight?: number;
	/**
	 * Only from custom scripts: the character's rules block (`character-rules.ts`). Official
	 * characters' blocks are our overlay files, read with `rulesOf`.
	 */
	rules?: CharacterRules;
	/** Only from custom scripts (an app extension): what its maker wrote about it. */
	almanac?: CharacterAlmanac;
	/** Only from custom scripts (an app extension): who made it. */
	credit?: CharacterCredit;
	/** Only from custom scripts (an app extension): the Helper, an AI, wrote some of it. */
	ai?: true;
}

/** One jinx between two characters, in the order TPI lists them (`jinxes.json`). */
export interface Jinx {
	characters: readonly [CharacterId, CharacterId];
	reason: string;
	/**
	 * What a script's own jinx changes in the app (`data/script-jinx-rules.ts`), in the format
	 * of one entry of a rules block's `jinxes`, `self` being the first character (the entry
	 * that holds it). Only on a script's jinx; TPI's take their rules from our rules files.
	 */
	rules?: JinxRules;
}

/** Night sheet steps that are not characters (`nightsheet.json`). */
export const NIGHT_MARKERS = ['dusk', 'minioninfo', 'demoninfo', 'dawn'] as const;
export type NightMarker = (typeof NIGHT_MARKERS)[number];

/** Official night order: position in the list is the order; there are no numbers. */
export interface NightSheet {
	firstNight: (CharacterId | NightMarker)[];
	otherNight: (CharacterId | NightMarker)[];
}

/** The `_meta` entry of a script (`script-schema.json`). */
/** The `ScriptMeta` fields that are plain text, read as such from a script's `_meta`. */
export const TEXT_META_KEYS = [
	'author',
	'version',
	'logo',
	'background',
	'almanac',
	'description'
] as const;

/** The longest script description (`ScriptMeta.description`) the builder takes, in characters. */
export const DESCRIPTION_MAX_LENGTH = 5000;

export interface ScriptMeta {
	name: string;
	author?: string;
	/**
	 * The script's own version, such as "1.2". Not in TPI's schema (which allows extra keys);
	 * written by the Script builder (Trevor, 2026-10-18).
	 */
	version?: string;
	logo?: string;
	hideTitle?: boolean;
	background?: string;
	almanac?: string;
	/**
	 * What the script is about, in the rich text of notes (`**bold**`, `*italic*`, typed
	 * lists). Not in TPI's schema (which allows extra keys): written by the Script builder, or
	 * carried over from a BotC Scripts version's Notes (Trevor, 2026-12-13).
	 */
	description?: string;
	/** Bootlegger homebrew rules, one per entry. */
	bootlegger?: string[];
	/**
	 * What the `bootlegger` lines do in play, as a rules block (M61f): the same parts a
	 * character's `rules` has, laid over the Bootlegger's own while it is in play
	 * (`script-rules.ts`). Not in TPI's schema (which allows extra keys): an app extension, so
	 * the lines stay the text people read and other tools still load the script.
	 */
	bootleggerRules?: CharacterRules;
	/**
	 * The fonts its creator chose (fonts.ts, Trevor 2026-12-22). Not in TPI's schema (which
	 * allows extra keys): an app extension.
	 */
	fonts?: MadeFonts;
	/**
	 * Whole special rule files the script brings (Trevor, 2026-12-22: rules inside a script), as
	 * their authors wrote them: read, checked and switched on by the modes (`modes/script-files.ts`).
	 * An app extension like `bootleggerRules`.
	 */
	specialRules?: readonly Readonly<Record<string, unknown>>[];
	/**
	 * The script's own `bootlegger` lines and their block while the Storyteller has them switched
	 * off in a game (`setScriptText`), kept so they can go back on. Never read from a script file
	 * nor written to one.
	 */
	textOff?: { bootlegger: string[]; bootleggerRules?: CharacterRules };
	/**
	 * The game the script plays (`data/ruleset/index.ts`), such as "werewolf". Not in TPI's
	 * schema (which allows extra keys): an app extension. Left out, the script plays Blood on the
	 * Clocktower.
	 */
	ruleset?: string;
	/**
	 * The game the script plays, written out whole, when it isn't the bundled game `ruleset`
	 * names: a game mode changed some of its parts, or it is a game of one's own. An app
	 * extension like `ruleset`; it travels with the script, so everyone in a room plays the same.
	 */
	game?: Ruleset;
	/** Custom night order for this script (ids and night markers). */
	firstNight?: string[];
	otherNight?: string[];
}

/**
 * A parsed script. Official characters are listed by id; characters defined in the
 * script itself (homebrew) carry their full data.
 */
export interface Script {
	meta?: ScriptMeta;
	entries: ScriptEntry[];
	/** Jinxes declared by homebrew characters on this script. Absent means none. */
	jinxes?: Jinx[];
	/** Its words in other languages, so each device in its game shows its reader's own. */
	languages?: ItemLanguages;
}

export type ScriptEntry =
	{ kind: 'official'; id: CharacterId } | { kind: 'custom'; character: Character };
