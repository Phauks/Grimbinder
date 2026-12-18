import { mayNominate } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'mayNominate',
	about: 'Whether `seatId` may nominate now.',
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return mayNominate(at.game, seatId as string, at.characters);
	}
};
