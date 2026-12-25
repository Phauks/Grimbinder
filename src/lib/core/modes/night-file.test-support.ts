/**
 * Whole one night games someone made: Before Sunup's parts, or Pie Thief's, under another name,
 * as the tests of the readers, the Library and New game add them.
 */
import { BEFORE_SUNUP, PIE_THIEF } from '#lib/core/testing/games/game-files.test-support.ts';
import { GAME_MODE_FORMAT } from './types.ts';

export function nightFileValue(played: 'cards' | 'dice' = 'cards', id = 'long-night') {
	const { alignments, types, setup, night, vote } = played === 'cards' ? BEFORE_SUNUP : PIE_THIEF;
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
