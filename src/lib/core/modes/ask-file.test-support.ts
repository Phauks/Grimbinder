/**
 * Whole secret word games of questions someone made: the parts of one the app brings under
 * another name, as the tests of the readers, the Library and New game add them.
 */
import insider from '#lib/core/data/ruleset/insider.json' with { type: 'json' };
import werewords from '#lib/core/data/ruleset/werewords.json' with { type: 'json' };
import { GAME_MODE_FORMAT } from './types.ts';

const GAMES = { insider, werewords };

export function askFileValue(like: keyof typeof GAMES = 'insider', id = 'who-knew') {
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
