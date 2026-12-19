import { exileThreshold } from '#lib/core/rules/day/voting.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'exileThreshold',
	about: 'How many votes an exile needs now, or null when there is no exile.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return exileThreshold(at.game, at.characters);
	}
};
