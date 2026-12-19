import { storytellerNominee } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'storytellerNominee',
	about: 'Whether the Storyteller may be nominated now.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return storytellerNominee(at.game, at.characters);
	}
};
