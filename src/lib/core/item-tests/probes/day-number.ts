import { dayNumber } from '#lib/core/rules/night/night-order.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'dayNumber',
	about: 'Which day of the game it is now (the first day is 1).',
	game: true,
	args: {},
	run: (input) => dayNumber(gameOf(input).game)
};
