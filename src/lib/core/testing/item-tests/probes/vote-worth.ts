import { voteWorth } from '#lib/core/rules/day/vote-weights.ts';
import { gameOf, type Probe } from './probe.ts';

/** What each seat's vote counts as, in seat order (a Mayor's counts twice). */
export const voteWorthProbe: Probe = {
	about: 'Each seat in order: what its vote counts as.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return at.game.seating.map((seatId) => voteWorth(at.game, seatId, at.characters));
	}
};
