/**
 * A game's character type names inside the engine's own sentences. Text that speaks of a type
 * writes its id and the form it needs, never Clocktower's word for it: `{demon_one}` ("Demon"),
 * `{demon_many}` ("Demons"), `{outsider_a}` ("an Outsider") and `{outsider_A}` to start a
 * sentence. The game file's `types` fill them, so a game that names its types differently reads
 * in its own words everywhere.
 */
import { MAIN_GAME } from './main-game.ts';
import { typeWord } from './ports.ts';
import type { Ruleset } from './types.ts';

/** How a sentence uses a type's name. */
export type TypeForm = 'one' | 'many' | 'a' | 'A';

const FORM = /\{([a-z][a-z0-9-]*)_(one|many|a|A)\}/g;

/** "a Demon", "an Outsider". */
const withArticle = (word: string): string => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

/** A type's forms in the game's words, or the main game's for a type this game has none of. */
function formsOf(ruleset: Ruleset, type: string): Record<TypeForm, string> {
	const word = typeWord(ruleset.types.some((t) => t.id === type) ? ruleset : MAIN_GAME, type);
	const said = withArticle(word.one);
	return { ...word, a: said, A: said.charAt(0).toUpperCase() + said.slice(1) };
}

/** `text` with each type named as `ruleset` names it. */
export function inTypeWords(text: string, ruleset: Ruleset = MAIN_GAME): string {
	if (!text.includes('{')) return text;
	return text.replace(FORM, (_, type: string, form: string) => {
		return formsOf(ruleset, type)[form as TypeForm];
	});
}

/** Every type's forms by the names text gives them, for the interface's messages (`termWords`). */
export function typeForms(ruleset: Ruleset): Record<string, string> {
	const ids = new Set([...MAIN_GAME.types, ...ruleset.types].map((type) => type.id));
	return Object.fromEntries(
		[...ids].flatMap((id) =>
			Object.entries(formsOf(ruleset, id)).map(([form, word]) => [`${id}_${form}`, word])
		)
	);
}
