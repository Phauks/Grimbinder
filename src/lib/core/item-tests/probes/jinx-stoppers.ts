import { jinxStoppers } from '#lib/core/rules/jinxes/jinx-ends.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxStoppers',
	about:
		"The players who may stop `owner`'s ability today by a jinx: { partner, seatId, stopped }.",
	game: true,
	args: { owner: { kind: 'character' } },
	run: (input, { owner }) => {
		const at = gameOf(input);
		return jinxStoppers(at.game, owner as string, at.characters);
	}
};
