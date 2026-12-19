import { notShownGiven } from '#lib/core/rules/jinxes/jinx-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'notShownGiven',
	about:
		'Each seat whose gained ability a jinx keeps it from being shown: { seatId, owner, partner }.',
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return notShownGiven(at.game, at.characters);
	}
};
