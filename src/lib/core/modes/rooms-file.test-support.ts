/**
 * A whole game of two rooms someone made: the parts of one of ours under another
 * name, as the tests of the readers, the Library and New game add it.
 */
import { TWO_CABINS } from '#lib/core/testing/games/game-files.test-support.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export function roomsFileValue(id = 'upstairs-downstairs') {
	const { alignments, types, setup, rooms } = TWO_CABINS;
	return {
		kind: 'game',
		format: GAME_MODE_FORMAT,
		id,
		name: 'Upstairs, Downstairs',
		version: 2,
		sources: [],
		game: { alignments, types, setup, rooms }
	};
}
