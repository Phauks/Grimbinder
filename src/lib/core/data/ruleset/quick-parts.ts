/**
 * The parts of a quick guessing game (`core/word-games/quick.ts`): each player in turn guesses as
 * many words as they can from the clues the others shout, before the clock runs out. Everyone
 * plays for themselves, so the file has no teams or roles, only how many can play (`setup`).
 */
import { about, COUNT, obj, opt, STR } from '#lib/core/data/field-spec.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_CHOICE } from './parts/setup.ts';

/** Every part of a quick guessing game: the shared setup, and its own. */
export const QUICK_PARTS = {
	setup: gamePart(SETUP_CHOICE),
	words: gamePart(
		about(
			'Where the words come from.',
			obj({ list: opt(about('The word list setup starts with, by its id.', STR)) })
		)
	),
	turns: gamePart(
		about(
			'The turns, one for each player a round. Each word guessed is a point.',
			obj({ seconds: about('How long each lasts, for the host to change at setup.', COUNT) })
		)
	)
} as const;
