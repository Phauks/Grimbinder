import { isGoodOrEvil, type Alignment, type Character, type CharacterType } from './types.ts';
import { MAIN_GAME } from './ruleset/main-game.ts';
import type { AlignmentRule, Ruleset } from './ruleset/types.ts';
import { startingAlignment, typeRole } from './ruleset/ports.ts';

/**
 * Whether a type's characters take a seat: every type but the game's rules (`role: 'rule'`),
 * which are held on the game and never seated, as Clocktower's Fabled and Loric are.
 */
export function isSeatable(type: CharacterType, ruleset: Ruleset = MAIN_GAME): boolean {
	return typeRole(ruleset, type) !== 'rule';
}

/** The colour a team wears: the good blue, the evil red, or another its game's file picks. */
export type TeamTone = 'good' | 'evil' | 'team-purple' | 'team-amber' | 'team-green' | 'team-teal';

/** Blue and red are the good and evil colours, whatever the team that wears them is called. */
const COLOUR_TONE: Readonly<Record<NonNullable<AlignmentRule['colour']>, TeamTone>> = {
	blue: 'good',
	red: 'evil',
	purple: 'team-purple',
	amber: 'team-amber',
	green: 'team-green',
	teal: 'team-teal'
};

/**
 * The colour a team wears in its game (Trevor, 2026-12-22, option A: "The game picks each
 * team's colour"): the one its file gives, else blue for good and red for evil. Any other team
 * whose file gives none has no colour.
 */
export function teamTone(
	alignment: Alignment | undefined,
	ruleset: { readonly alignments: readonly Pick<AlignmentRule, 'id' | 'colour'>[] }
): TeamTone | undefined {
	const colour = ruleset.alignments.find((a) => a.id === alignment)?.colour;
	if (colour) return COLOUR_TONE[colour];
	return isGoodOrEvil(alignment) ? alignment : undefined;
}

/**
 * The colour family a character type's headings and labels use: its team's for
 * the seated types, by the alignment the game's types part gives them, purple for Travellers (Trevor, 2026-10-18), and the Fabled and Loric tokens'
 * own gold and green (Trevor, 2026-10-29).
 */
export type TypeTone = TeamTone | 'traveller' | 'fabled' | 'loric';

/** The parts of a game that give a type its team and the team its colour. */
export interface TeamedTypes {
	readonly types: readonly { readonly id: string; readonly alignment?: string }[];
	readonly alignments: readonly Pick<AlignmentRule, 'id' | 'colour'>[];
}

export function typeTone(
	type: CharacterType,
	ruleset: TeamedTypes = MAIN_GAME
): TypeTone | undefined {
	switch (type) {
		case 'traveller':
		case 'fabled':
		case 'loric':
			return type;
		default:
			return teamTone(defaultAlignment(type, ruleset), ruleset);
	}
}

/**
 * The alignment a character starts with, from its type in the game's types part. In
 * Clocktower, Townsfolk and Outsiders are good and Minions and Demons are evil; Travellers
 * have none (the Storyteller chooses when one is assigned), and Fabled and Loric have none
 * because they are not players' characters (https://wiki.bloodontheclocktower.com/Character_Types).
 * Another game's type may start on a team of its own.
 */
export function defaultAlignment(
	type: CharacterType,
	ruleset: Pick<TeamedTypes, 'types'> = MAIN_GAME
): Alignment | undefined {
	return startingAlignment(ruleset, type);
}

/**
 * A custom character: one in neither an official edition nor a game's bundled set (Trevor,
 * 2026-12-17: "custom characters are simply those who are not bundled with the base game").
 */
export function isCustomCharacter(character: Pick<Character, 'edition' | 'game'>): boolean {
	return character.edition === undefined && character.game === undefined;
}
