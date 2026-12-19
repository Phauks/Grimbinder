import { livingByTeam } from '#lib/core/rules/day/voting.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'livingByTeam',
	about: 'How many players in play are alive now: { alive, good, evil, unknown }.',
	game: true,
	args: {},
	run: (input) => livingByTeam(gameOf(input).game)
};
