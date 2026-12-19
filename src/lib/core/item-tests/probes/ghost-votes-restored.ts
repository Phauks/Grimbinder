import { ghostVotesRestored } from '#lib/core/rules/day/voting-table.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'ghostVotesRestored',
	about:
		'The dead seats whose spent vote token a rule gives back now, on the final day when `finalDay`; [] when none.',
	game: true,
	args: { finalDay: { kind: 'boolean' } },
	run: (input, { finalDay }) => {
		const at = gameOf(input);
		return ghostVotesRestored(at.game, at.characters, finalDay as boolean);
	}
};
