/**
 * A whole game of two rooms someone made: the parts of the one the app brings under another
 * name, as the tests of the readers, the Library and New game add it.
 */
import twoRooms from '#lib/core/data/ruleset/two-rooms.json' with { type: 'json' };
import { GAME_MODE_FORMAT } from './types.ts';

export function roomsFileValue(id = 'upstairs-downstairs') {
	const { alignments, types, setup, rooms } = twoRooms;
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
