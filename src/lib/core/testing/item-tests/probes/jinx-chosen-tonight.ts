import { jinxChosenTonight } from '#lib/core/rules/jinxes/jinx-choices.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxChosenTonight',
	about:
		"The jinx partners chosen tonight by a jinx's night choice: { seatId, partner, by: { characterId, seatId }, outcome }.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return jinxChosenTonight(at.game, at.characters);
	}
};
