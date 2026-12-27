/**
 * A ruleset: one social deduction game, described as data (Trevor, 2026-12-16: "a generic
 * social deduction engine, with port and seams for the kind of games ppl wanna play"). The
 * engine's core (seats, characters, deaths, the board, the live room) is shared; each part of
 * a game is a port, and its module is the value the game gives it. Blood on the Clocktower is
 * the first ruleset (`main-game.json`); the plan for the others is in
 * /mnt/project-files/agnostic-games/ and /mnt/project-files/game-builder/design.md.
 *
 * The parts are modular (Trevor, 2026-12-17: "design it modularly to enable removing or adding
 * parts as necessary"): each is one file in `parts/` holding its spec, and every type below is
 * the value its spec reads, so a part's shape is written once.
 */
import type { SpecValue } from '#lib/core/data/field-spec.ts';
import type { MadeFonts } from '#lib/core/data/fonts.ts';
import type { SetCard } from '#lib/core/data/info-token-cards.ts';
import type { NightSheet } from '#lib/core/data/types.ts';
import type { GAME_PARTS } from './parts/index.ts';

type PartValue<K extends keyof typeof GAME_PARTS> = SpecValue<(typeof GAME_PARTS)[K]['spec']>;

export type AlignmentId = string;

/** One word in its two forms, as people read it: "1 Outsider", "3 Outsiders". */
export interface Word {
	one: string;
	many: string;
}

/** The game's own words, shown wherever the app names these parts (`parts/terms.ts`). */
export type Terms = PartValue<'terms'>;
/** One character type, in the game's own words (`parts/types.ts`). */
export type TypeRule = PartValue<'types'>[number];
/** A side of the game and what it needs to win (`parts/alignments.ts`). */
export type AlignmentRule = PartValue<'alignments'>[number];
/** One thing an alignment needs for its win. */
export type WinCondition = AlignmentRule['win'][number];
/** How characters are dealt (`parts/setup.ts`). */
export type SetupRule = PartValue<'setup'>;
/** The day vote (`parts/day.ts`). */
export type DayRule = PartValue<'day'>;
/** What happens when a player dies (`parts/death.ts`). */
export type DeathRule = PartValue<'death'>;
/** Who runs the night (`parts/night.ts`). */
export type NightRule = PartValue<'night'>;
/** How the game moves through its rounds, and their names (`parts/rounds.ts`). */
export type RoundsRule = PartValue<'rounds'>;

/** One rules term and its definition (`parts/rulebook.ts`). */
export type RulebookEntry = PartValue<'rulebook'>[number];

/** Every part of a game (`parts/index.ts`). */
export type GameParts = { [K in keyof typeof GAME_PARTS]: PartValue<K> };

/** A game: its name and where its rules come from, then every part. */
export type Ruleset = {
	id: string;
	name: string;
	/**
	 * The ruleset's version, a whole number from 1 (Trevor, 2026-12-17: "modes will need to be
	 * verified against a version number of the game, in case there are updates"). It goes up
	 * whenever the ruleset's file changes (`version.test.ts` pins each version's file), and a mode
	 * or special rule names the versions it was written for (`modes/games.ts`).
	 */
	version: number;
	/**
	 * The oldest version whose modes and special rules still play right with this one; none, only
	 * this version's. Raised to the new version by a change that could break one written before
	 * it, so an edit that changes no play doesn't mark every published file "for older rules".
	 */
	fitsFrom?: number;
	/**
	 * The page the rules come from, linked on New game; empty when the app has none to link (the
	 * Clocktower wiki is never linked, Trevor 2026-12-17).
	 */
	source: string;
	/**
	 * What the game is, in a line or two: New game shows it under the Game drop-down (Trevor,
	 * 2026-12-18), and a game published to the Workshop starts its description from it.
	 */
	about?: string;
	/**
	 * Where the game is listed, in its author's own words, such as Execution games (Trevor,
	 * 2026-12-17). Not part of its rules: changing them needs no new version.
	 */
	categories: string[];
	/**
	 * Info token cards of the game's own, listed with the cards every game has (Trevor,
	 * 2026-12-18: "Designating what info tokens could be in play"). Only a game of one's own
	 * carries them, from its file (`modes/game-contents.ts`).
	 */
	infoTokens?: SetCard[];
	/**
	 * The night order of every character the game holds, worked out from their own places
	 * (`rules/night/game-sheet.ts`), so a script with only some of them keeps it.
	 */
	nightSheet?: NightSheet;
	/**
	 * The fonts its creator chose (Trevor, 2026-12-22); a script's own, and a reader's, win. Only
	 * a game of one's own carries them.
	 */
	fonts?: MadeFonts;
} & GameParts;
