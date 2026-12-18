import { blockThreshold } from '#lib/core/rules/day/voting.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'blockThreshold',
	about:
		'The living count and the votes the block needs now: { alive, needed, mostVotes? }, mostVotes the character that needs no majority.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return blockThreshold(at.game, at.characters);
	}
};
