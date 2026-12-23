/**
 * A whole secret word game of places someone made: the parts of the one the app brings under
 * another name, as the tests of the readers, the Library and New game add it.
 */
import spyfall from '#lib/core/data/ruleset/spyfall.json' with { type: 'json' };
import { GAME_MODE_FORMAT } from './types.ts';

export function placeFileValue(id = 'where-are-we') {
	const { alignments, types, setup, places, questions, accusations, points } = spyfall;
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
