import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import { gameOf, type Probe } from './probe.ts';

/** The Fabled and Loric in play (M103: the rules the game keeps that have a group). */
export const probe: Probe = {
	id: 'ruleCharactersInPlay',
	about: 'The ids of the Fabled and Loric in play, in the order added.',
	game: true,
	args: {},
	run: (input) => ruleCharacterIds(gameOf(input).game)
};
