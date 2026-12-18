import { jinxChoiceMisfits, type NightChooser } from '#lib/core/rules/jinxes/jinx-choices.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'jinxChoiceMisfits',
	about:
		'The players `chooser` (a night chooser, as `nightChoosers` gives it) may not pick tonight: the dead, those picked before and, for `who: good`, the evil.',
	game: true,
	args: { chooser: { kind: 'any' } },
	run: (input, { chooser }) => {
		const at = gameOf(input);
		return jinxChoiceMisfits(at.game, chooser as NightChooser);
	}
};
