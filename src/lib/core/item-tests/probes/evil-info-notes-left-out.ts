import { evilInfoNotesLeftOut } from '#lib/core/rules/jinxes/holder-jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'evilInfoNotesLeftOut',
	about: 'The characters whose notes a jinx leaves out of the Minion and Demon info.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return evilInfoNotesLeftOut(at.game, at.characters);
	}
};
