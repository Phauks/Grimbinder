import { storytellerNominates } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'storytellerNominates',
	about: 'The characters whose working ability lets only the Storyteller nominate today.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return storytellerNominates(at.game, at.characters);
	}
};
