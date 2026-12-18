/**
 * The game's own words (`parts/terms.ts`) as interface text fills them in: `Host` as the game
 * writes it, `board` starting lower case for the middle of a sentence. The host and the role
 * have no lower case form: messages already name `{host}` and `{role}` for their own values.
 */
import type { Ruleset } from './types.ts';

const lowerFirst = (word: string): string => word.charAt(0).toLocaleLowerCase() + word.slice(1);

/** Each of the game's words, as written, and starting lower case where text needs it. */
export function termWords(ruleset: Ruleset) {
	const { host, elimination, role, board } = ruleset.terms;
	return {
		Host: host,
		Elimination: elimination,
		elimination: lowerFirst(elimination),
		Role: role,
		Board: board,
		board: lowerFirst(board)
	};
}
