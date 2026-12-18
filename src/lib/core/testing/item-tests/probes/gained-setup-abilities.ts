import { gainedSetupAbilities } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gainedSetupAbilities',
	about:
		'The characters whose setup change players hold beyond their own character (a Marionette who thinks they are the Balloonist).',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return gainedSetupAbilities(at.game, at.characters);
	}
};
