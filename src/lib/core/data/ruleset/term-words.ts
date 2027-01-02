/**
 * The game's own words (`parts/terms.ts`) as interface text fills them in: `Host` as the game
 * writes it, `board` starting lower case for the middle of a sentence. The host and the role
 * have no lower case form: messages already name `{host}` and `{role}` for their own values.
 * The elimination's verb forms (`Eliminate`, `eliminated`) are neutral words for a game that
 * leaves them out, never Clocktower's.
 *
 * A rule that changes how two characters work together is an Interaction Override unless the
 * game names it (Trevor, 2026-12-18: "Interaction Overrides, but allow for games to rename to
 * anything they want"); Blood on the Clocktower calls them Jinxes.
 */
import { typeForms } from './type-text.ts';
import type { Ruleset } from './types.ts';

const lowerFirst = (word: string): string => word.charAt(0).toLocaleLowerCase() + word.slice(1);
/** Each word starting lower case, for a name of more than one word ("interaction overrides"). */
const lowerWords = (words: string): string => words.split(' ').map(lowerFirst).join(' ');

export const DEFAULT_OVERRIDE = 'Interaction Override';
export const DEFAULT_OVERRIDES = 'Interaction Overrides';

/**
 * The words of a screen every game shares, and of a game with no Storyteller and no grim (Trevor,
 * 2027-01-02: "we use the word grim and other social deduction terms within general purpose
 * components like call"): the Room, a table of cards and pieces, a card or party game.
 */
const ANY_GAME = { host: 'host', board: 'Table', town: 'Room' } as const;

/** The game's words, with `ANY_GAME`'s in place of those only some games have. */
export const anyGameWords = (ruleset: Ruleset) =>
	termWords({ ...ruleset, terms: { ...ruleset.terms, ...ANY_GAME } }, ANY_GAME.town);

/**
 * Each of the game's words, as written, and starting lower case where text needs it. `town` is
 * the name of the call's main place, where everyone is who isn't apart with someone.
 */
export function termWords(ruleset: Ruleset, town = 'Town') {
	const { host, elimination, role, board } = ruleset.terms;
	const eliminate = ruleset.terms.eliminate ?? 'Eliminate';
	const eliminated = ruleset.terms.eliminated ?? 'eliminated';
	const override = ruleset.terms.override ?? DEFAULT_OVERRIDE;
	const overrides = ruleset.terms.overrides ?? DEFAULT_OVERRIDES;
	return {
		...typeForms(ruleset),
		Host: host,
		Town: town,
		Elimination: elimination,
		elimination: lowerFirst(elimination),
		Eliminate: eliminate,
		eliminate: lowerFirst(eliminate),
		Eliminated: eliminated.charAt(0).toLocaleUpperCase() + eliminated.slice(1),
		eliminated: lowerFirst(eliminated),
		Role: role,
		Board: board,
		board: lowerFirst(board),
		Override: override,
		override: lowerWords(override),
		Overrides: overrides,
		overrides: lowerWords(overrides)
	};
}
