import { blockThreshold } from '#lib/core/rules/day/voting.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'blockThreshold',
	about:
		"The day's vote threshold now in full: { alive, needed, mostVotes? }, `alive` counting the players in play who are alive.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return blockThreshold(at.game, at.characters);
	}
};
