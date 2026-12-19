import { nominationsPerDay } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nominationsPerDay',
	about: 'How many nominations `seat` may make today.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return nominationsPerDay(at.game, seat as string, at.characters);
	}
};
