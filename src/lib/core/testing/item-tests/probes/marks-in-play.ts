import { marksInPlay } from '#lib/core/rules/day/day-marks.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'marksInPlay',
	about: 'The day marks some character in play learns, such as "minion-nominated".',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return marksInPlay(at.game, at.characters);
	}
};
