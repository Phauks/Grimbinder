/**
 * Whole secret word games someone made: the parts of one of ours under another name, as
 * the tests of the readers, the Library and New game add them.
 */
import {
	CROSSED_WIRES,
	IMPOSTER,
	SKETCHY_CHARACTER
} from '#lib/core/testing/games/game-files.test-support.ts';
import { GAME_MODE_FORMAT } from './types.ts';

const GAMES = {
	imposter: IMPOSTER,
	'crossed-wires': CROSSED_WIRES,
	'sketchy-character': SKETCHY_CHARACTER
};

export function wordFileValue(like: keyof typeof GAMES = 'imposter', id = 'odd-one') {
	const { alignments, types, setup, word, clues, vote } = GAMES[like];
	return {
		kind: 'game',
		format: GAME_MODE_FORMAT,
		id,
		name: 'Odd One',
		version: 2,
		sources: [],
		game: { alignments, types, setup, word, clues, vote }
	};
}
