/**
 * The order of the characters on a script that is built or tidied:
 *
 * - Character types in the game's order.
 * - Within a type, by when the ability acts, read from the phrase it starts with: first the
 *   nights, then the days, then the rest. An ability takes the longest listed phrase it starts
 *   with ("Each night*" before "Each night"); the `*` is part of the text, matched literally.
 * - Abilities that start with none of the phrases come last.
 * - Ties: shorter ability text first, then shorter character name, then alphabetical.
 *
 * A game's own scripts keep the order they were written in: nothing sorts a script
 * automatically; this is for tools that build or tidy a script.
 */
import { CHARACTER_TYPES, type Character, type CharacterType } from './types.ts';

/** The phrases, in order. Each is its own rank. */
export const SORT_ORDER_PHRASES: readonly string[] = [
	'Night 1',
	'You start knowing',
	'At night',
	'At dusk',
	'Each dusk*',
	'Every night',
	'Each night',
	'Nights 2+',
	'Each night*',
	'Every day',
	'Each day',
	'Once, at night',
	'Once per game, at night',
	'Once, nights 2+',
	'Once per game, at night*',
	'Once, by day',
	'Once, during the day',
	'Once per game, during the day',
	'Once',
	'Once per game',
	'Your first night',
	'On your 1st night',
	'Your first day',
	'On your 1st day',
	'Always',
	'You think',
	'You are',
	'You have',
	'You do not know',
	'You might',
	'You',
	'When you die',
	'When you learn that you died',
	'When you are executed',
	'When',
	'If you die at night',
	'If you die',
	'If you died',
	'If you',
	'If executed',
	'If both',
	'If there are 5 or more players alive',
	'If',
	'All players',
	'All',
	'The 1st time',
	'The first time',
	'The',
	'Good',
	'Evil',
	'Players'
];

/** The rank of an ability's opening phrase; past the end when none matches. */
export function sortOrderRank(ability: string): number {
	const text = ability;
	let best = -1;
	SORT_ORDER_PHRASES.forEach((phrase, i) => {
		// A phrase must end at a word boundary: "You" doesn't match "Your".
		if (!text.startsWith(phrase)) return;
		const next = text.charAt(phrase.length);
		if (/[A-Za-z0-9]/.test(next)) return;
		if (best === -1 || phrase.length > SORT_ORDER_PHRASES[best].length) best = i;
	});
	return best === -1 ? SORT_ORDER_PHRASES.length : best;
}

/**
 * Compares two characters in the standard order. `types` is the type order: the main game's, or
 * another game's own types (Werewolf's Villagers before its Werewolves).
 */
export function compareSortOrder(
	a: Pick<Character, 'type' | 'ability' | 'name'>,
	b: Pick<Character, 'type' | 'ability' | 'name'>,
	types: readonly CharacterType[] = CHARACTER_TYPES
): number {
	return (
		types.indexOf(a.type) - types.indexOf(b.type) ||
		sortOrderRank(a.ability) - sortOrderRank(b.ability) ||
		a.ability.length - b.ability.length ||
		a.name.length - b.name.length ||
		a.name.localeCompare(b.name, 'en')
	);
}

/** A copy of the characters in the standard order. */
export function sortByStandardOrder<C extends Pick<Character, 'type' | 'ability' | 'name'>>(
	characters: readonly C[],
	types: readonly CharacterType[] = CHARACTER_TYPES
): C[] {
	return [...characters].sort((a, b) => compareSortOrder(a, b, types));
}
