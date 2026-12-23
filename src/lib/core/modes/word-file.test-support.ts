/**
 * Whole secret word games someone made: the parts of one the app brings under another name, as
 * the tests of the readers, the Library and New game add them.
 */
import fakeArtist from '#lib/core/data/ruleset/fake-artist.json' with { type: 'json' };
import { CROSSED_WIRES, IMPOSTER } from '#lib/core/testing/games/game-files.test-support.ts';
import { GAME_MODE_FORMAT } from './types.ts';

const GAMES = { imposter: IMPOSTER, 'crossed-wires': CROSSED_WIRES, 'fake-artist': fakeArtist };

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
