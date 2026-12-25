/**
 * A whole game of elections someone made: Dry County's parts under another name, as the tests of the
 * readers, the Library and New game add it.
 */
import { DRY_COUNTY } from '#lib/core/testing/games/game-files.test-support.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export function electionFileValue(id = 'round-table', name = 'Round Table') {
	const { alignments, types, setup, election } = DRY_COUNTY;
	return {
		kind: 'game',
		format: GAME_MODE_FORMAT,
		id,
		name,
		version: 2,
		sources: [],
		game: { alignments, types, setup, election }
	};
}
