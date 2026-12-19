import { isGoodOrEvil, type Alignment, type Character, type CharacterType } from './types.ts';
import { BOTC } from './ruleset/botc.ts';
import type { Ruleset } from './ruleset/types.ts';
import { startingAlignment } from './ruleset/ports.ts';

/** Types that take a seat. Fabled and Loric are rule characters held on the game, never seated. */
export type SeatableType = Exclude<CharacterType, 'fabled' | 'loric'>;

export function isSeatable(type: CharacterType): type is SeatableType {
	return type !== 'fabled' && type !== 'loric';
}

/**
 * The colour family a character type's headings and labels use: good and evil for the
 * seated types, by the alignment the game's types part gives them, purple for Travellers (Trevor, 2026-10-18), and the Fabled and Loric tokens'
 * own gold and green (Trevor, 2026-10-29).
 */
export type TypeTone = 'good' | 'evil' | 'traveller' | 'fabled' | 'loric';

export function typeTone(type: CharacterType, ruleset: Ruleset = BOTC): TypeTone | undefined {
	switch (type) {
		case 'traveller':
		case 'fabled':
		case 'loric':
			return type;
		default: {
			const alignment = defaultAlignment(type, ruleset);
			return isGoodOrEvil(alignment) ? alignment : undefined;
		}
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
	ruleset: Ruleset = BOTC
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
