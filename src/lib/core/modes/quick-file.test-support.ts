/**
 * A whole quick guessing game someone made: the parts of the one the app brings under another
 * name, as the tests of the readers, the Library and New game add it.
 */
import headsUp from '#lib/core/data/ruleset/heads-up.json' with { type: 'json' };
import { GAME_MODE_FORMAT } from './types.ts';

export function quickFileValue(id = 'quick-quick') {
	const { setup, words, turns } = headsUp;
	return {
		kind: 'game',
		format: GAME_MODE_FORMAT,
		id,
		name: 'Quick Quick',
		version: 2,
		sources: [],
		game: { setup, words, turns }
	};
}
