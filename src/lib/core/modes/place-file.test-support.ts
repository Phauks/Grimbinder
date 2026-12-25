/**
 * A whole secret word game of places someone made: the parts of one of ours under
 * another name, as the tests of the readers, the Library and New game add it.
 */
import { OUT_OF_PLACE } from '#lib/core/testing/games/game-files.test-support.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export function placeFileValue(id = 'where-are-we') {
	const { alignments, types, setup, places, questions, accusations, points } = OUT_OF_PLACE;
	return {
		kind: 'game',
		format: GAME_MODE_FORMAT,
		id,
		name: 'Where Are We',
		version: 2,
		sources: [],
		game: { alignments, types, setup, places, questions, accusations, points }
	};
}
