import { jinxGuessers } from '#lib/core/rules/jinxes/jinx-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxGuessers',
	about: 'Each seat a jinx lets guess its partner now: { seatId, owner, partner, partnerSeats }.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return jinxGuessers(at.game, at.characters);
	}
};
