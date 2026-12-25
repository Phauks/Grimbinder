/**
 * A whole game of made-up answers someone made: the parts of the one the app brings under another
 * name, as the tests of the readers, the Library and New game add it.
 */
import { FOOLS_GOLD } from '#lib/core/testing/games/game-files.test-support.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export function bluffFileValue(id = 'tall-tales') {
	const { types, setup, answers, turns, points } = FOOLS_GOLD;
	return {
		kind: 'game',
		format: GAME_MODE_FORMAT,
		id,
		name: 'Tall Tales',
		version: 2,
		sources: [],
		game: { types, setup, answers, turns, points }
	};
}
