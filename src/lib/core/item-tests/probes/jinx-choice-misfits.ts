import { jinxChoiceMisfits, nightChoosers } from '#lib/core/rules/jinxes/jinx-choices.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxChoiceMisfits',
	about:
		"The seats that don't fit the night choice of `chooser` (a character choosing by a jinx) tonight: the dead, those chosen before and, choosing good players, the evil; null when it doesn't choose.",
	game: true,
	args: { chooser: { kind: 'character' } },
	run: (input, { chooser }) => {
		const at = gameOf(input);
		const found = nightChoosers(at.game, at.characters).find((c) => c.characterId === chooser);
		return found ? jinxChoiceMisfits(at.game, found) : null;
	}
};
