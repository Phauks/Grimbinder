import { todaysNominations } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'todaysNominations',
	about: "Today's nominations in the order they were made: { nominator, nominee, votes?, ... }.",
	game: true,
	args: {},
	run: (input) => todaysNominations(gameOf(input).game)
};
