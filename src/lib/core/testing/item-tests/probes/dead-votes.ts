import { votesWithoutToken } from '#lib/core/rules/day/voting.ts';
import { gameOf, type Probe } from './probe.ts';

/**
 * Each seat's votes that need no ghost vote, in seat order: a number, or null where the seat
 * votes as usual (alive, or dead with its one ghost vote). A game whose dead never vote gives
 * the dead 0.
 */
export const probe: Probe = {
	id: 'day.deadVotes',
	about: 'Each seat in order: votes needing no ghost vote, or null where the seat votes as usual.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return at.game.seating.map(
			(seatId) => votesWithoutToken(at.game, seatId, at.characters) ?? null
		);
	}
};
