/**
 * Whole secret word games of questions someone made: the parts of one of ours under
 * another name, as the tests of the readers, the Library and New game add them.
 */
import { LEADING_QUESTION, MOONWORD } from '#lib/core/testing/games/game-files.test-support.ts';
import { GAME_MODE_FORMAT } from './types.ts';

const GAMES = { 'leading-question': LEADING_QUESTION, moonword: MOONWORD };

export function askFileValue(like: keyof typeof GAMES = 'leading-question', id = 'who-knew') {
	const { alignments, types, setup, word, questions, ending } = GAMES[like];
	return {
		kind: 'game',
		format: GAME_MODE_FORMAT,
		id,
		name: 'Who Knew',
		version: 2,
		sources: [],
		game: { alignments, types, setup, word, questions, ending }
	};
}
