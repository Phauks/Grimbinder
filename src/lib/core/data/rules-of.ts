/**
 * Reading a character's rules block. Apart from the official blocks themselves
 * (`rules/index.ts`), which load with the character data, so a screen that only reads a
 * character doesn't download every official character's rules first.
 */
import type { CharacterRules } from './character-rules.ts';
import type { CharacterId } from './types.ts';

/**
 * A character's rules block, from the game's character lookup: every character carries its
 * own (an official one gets its file when game data loads, a custom one its script entry's
 * `rules`), so there is one way to read it.
 */
export function rulesOf(
	characterId: CharacterId,
	characters: ReadonlyMap<CharacterId, { rules?: CharacterRules }>
): CharacterRules | undefined {
	return characters.get(characterId)?.rules;
}

/** A character's rules block, from the character itself. */
export function rulesOfCharacter(character: {
	rules?: CharacterRules;
}): CharacterRules | undefined {
	return character.rules;
}

/**
 * A character's rules in a game: its block, with its optional rule's keys in place of its own
 * when the game turned that rule on at the start (`Game.optionalRules`).
 */
export function rulesIn(
	game: { readonly optionalRules?: readonly CharacterId[] },
	characterId: CharacterId,
	characters: ReadonlyMap<CharacterId, { rules?: CharacterRules }>
): CharacterRules | undefined {
	const rules = rulesOf(characterId, characters);
	if (!rules?.optionalRule || !game.optionalRules?.includes(characterId)) return rules;
	return { ...rules, ...rules.optionalRule };
}
