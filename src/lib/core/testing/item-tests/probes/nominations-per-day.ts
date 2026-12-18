import { nominationsPerDay } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nominationsPerDay',
	about: 'How many nominations `seatId` may make today.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return nominationsPerDay(at.game, seatId as string, at.characters);
	}
};
