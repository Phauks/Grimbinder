/**
 * Whole one night games someone made: One Night's parts, or Cheese Thief's, under another name,
 * as the tests of the readers, the Library and New game add them.
 */
import cheeseThief from '#lib/core/data/ruleset/cheese-thief.json' with { type: 'json' };
import oneNight from '#lib/core/data/ruleset/one-night.json' with { type: 'json' };
import { GAME_MODE_FORMAT } from './types.ts';

export function nightFileValue(played: 'cards' | 'dice' = 'cards', id = 'long-night') {
	const { alignments, types, setup, night, vote } = played === 'cards' ? oneNight : cheeseThief;
	return {
		kind: 'game',
		format: GAME_MODE_FORMAT,
		id,
		name: 'Long Night',
		version: 2,
		sources: [],
		game: { alignments, types, setup, night, vote }
	};
}
