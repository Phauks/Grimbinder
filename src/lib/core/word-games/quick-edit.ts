/**
 * Changes to a quick guessing game being written (the Game designer), each taking the game's
 * parts and giving them back changed (`ask-edit.ts` has a game of questions').
 */
import { filled } from '#lib/core/data/fill-spec.ts';
import { QUICK_PARTS } from '#lib/core/data/ruleset/quick-parts.ts';
import type { QuickParts } from '#lib/core/data/ruleset/read-quick.ts';
import { isObject } from '#lib/core/data/validate.ts';
import { withSetting } from '#lib/core/modes/table-edit.ts';
import { isQuickGame, QUICK_GAMES, quickRules } from './quick-rules.ts';

/** A game's parts as far as they are written, the rest left blank (`filled`). */
export function quickDraft(game: unknown): QuickParts {
	const own = isObject(game) ? game : {};
	return {
		setup: filled(QUICK_PARTS.setup.spec, own.setup),
		words: filled(QUICK_PARTS.words.spec, own.words),
		turns: filled(QUICK_PARTS.turns.spec, own.turns)
	};
}

/** One of the app's quick guessing games as a new game's parts, to change from there. */
export function quickStart(id: string): QuickParts {
	const { setup, words, turns } = isQuickGame(id) ? quickRules(id) : QUICK_GAMES[0]!;
	return structuredClone({ setup, words, turns });
}

/** The word list setup starts with, or whichever the host last chose. */
export const withQuickList = (game: QuickParts, list: string | undefined): QuickParts => ({
	...game,
	words: withSetting(game.words, 'list', list)
});
