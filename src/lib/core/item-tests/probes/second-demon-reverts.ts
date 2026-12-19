import { secondDemonReverts } from '#lib/core/rules/jinxes/jinx-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'secondDemonReverts',
	about:
		'Each player marked the Demon who goes back to their own character beside a second Demon, by a jinx: { seatId, owner, partner }.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return secondDemonReverts(at.game, at.characters);
	}
};
