import { gainedEnd } from '#lib/core/rules/jinxes/jinx-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gainedEnd',
	about:
		'The game end the ability `seat` gained by a jinx brings, as { partner, winner }, or null.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return gainedEnd(at.game, seat as string, at.characters);
	}
};
