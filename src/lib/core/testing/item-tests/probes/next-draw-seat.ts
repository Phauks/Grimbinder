import { nextDrawSeat } from '#lib/core/rules/setup/bag-plan.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nextDrawSeat',
	about:
		'The seat that takes the next character at setup, in seating order; null when none is open.',
	game: true,
	args: {},
	run: (input) => nextDrawSeat(gameOf(input).game)
};
