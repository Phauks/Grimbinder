import { blockThreshold } from '#lib/core/rules/day/voting.ts';
import { gameOf, type Probe } from './probe.ts';

/** How many votes the day's elimination needs now. */
export const probe: Probe = {
	id: 'day.votesNeeded',
	about: "How many votes the day's elimination needs, with the players alive now.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return blockThreshold(at.game, at.characters).needed ?? null;
	}
};
