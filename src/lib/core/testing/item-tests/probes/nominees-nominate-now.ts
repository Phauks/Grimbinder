import { nomineesNominateNow } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nomineesNominateNow',
	about: 'The characters whose ability makes each nominee nominate straight away today (the riot).',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return nomineesNominateNow(at.game, at.characters);
	}
};
