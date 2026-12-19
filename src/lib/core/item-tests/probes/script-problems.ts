import type { Probe } from './probe.ts';

/** The problems found loading the script; none for a script that loads cleanly. */
export const probe: Probe = {
	id: 'script.problems',
	about: 'The problems found loading the script, as messages; [] when it loads cleanly.',
	game: false,
	args: {},
	run: ({ problems }) => problems
};
