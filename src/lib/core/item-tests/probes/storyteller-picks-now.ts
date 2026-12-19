import { storytellerPicksNow } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'storytellerPicksNow',
	about: 'The jinx partners that make the Storyteller choose for `changer` tonight; [] when none.',
	game: true,
	args: { changer: { kind: 'character' } },
	run: (input, { changer }) => {
		const at = gameOf(input);
		return storytellerPicksNow(at.game, changer as string, at.characters);
	}
};
