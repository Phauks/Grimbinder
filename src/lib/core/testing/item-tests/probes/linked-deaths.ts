import { linkedDeaths } from '#lib/core/rules/abilities/linked-death.ts';
import { gameOf, type Probe } from './probe.ts';

/**
 * Each seat in order: the seats (counted from 0) the board offers to mark dead with it, now that
 * it is dead, or [] where it takes nobody with it (a dead Lover takes the other Lover).
 */
export const probe: Probe = {
	id: 'death.linked',
	about: 'Each seat in order: the seats (from 0) offered to die with it, or [] if none.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return at.game.seating.map((seatId) =>
			(linkedDeaths(at.game, seatId, at.characters)?.seatIds ?? []).map((id) =>
				at.game.seating.indexOf(id)
			)
		);
	}
};
