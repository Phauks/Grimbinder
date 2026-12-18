/**
 * The game's own words (`parts/terms.ts`) as interface text fills them in: `Host` as the game
 * writes it, `board` starting lower case for the middle of a sentence. The host and the role
 * have no lower case form: messages already name `{host}` and `{role}` for their own values.
 * The elimination's verb forms (`Eliminate`, `eliminated`) are neutral words for a game that
 * leaves them out, never Clocktower's.
 */
import type { Ruleset } from './types.ts';

const lowerFirst = (word: string): string => word.charAt(0).toLocaleLowerCase() + word.slice(1);

/** Each of the game's words, as written, and starting lower case where text needs it. */
export function termWords(ruleset: Ruleset) {
	const { host, elimination, role, board } = ruleset.terms;
	const eliminate = ruleset.terms.eliminate ?? 'Eliminate';
	const eliminated = ruleset.terms.eliminated ?? 'eliminated';
	return {
		Host: host,
		Elimination: elimination,
		elimination: lowerFirst(elimination),
		Eliminate: eliminate,
		eliminate: lowerFirst(eliminate),
		Eliminated: eliminated.charAt(0).toLocaleUpperCase() + eliminated.slice(1),
		eliminated: lowerFirst(eliminated),
		Role: role,
		Board: board,
		board: lowerFirst(board)
	};
}
