/**
 * A whole game of elections someone made: Avalon's parts under another name, as the tests of the
 * readers, the Library and New game add it.
 */
import avalon from '#lib/core/data/ruleset/avalon.json' with { type: 'json' };
import { GAME_MODE_FORMAT } from './types.ts';

export function electionFileValue(id = 'round-table', name = 'Round Table') {
	const { alignments, types, setup, election } = avalon;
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
