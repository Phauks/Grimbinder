import { exileThreshold } from '#lib/core/rules/day/voting.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'exileThreshold',
	about:
		'How many players must support an exile now, while a living Traveller is in play; null when nobody can be exiled.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return exileThreshold(at.game, at.characters) ?? null;
	}
};
