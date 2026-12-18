import { mayNominate } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'mayNominate',
	about: 'Whether `seat` may nominate today.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return mayNominate(at.game, seat as string, at.characters);
	}
};
