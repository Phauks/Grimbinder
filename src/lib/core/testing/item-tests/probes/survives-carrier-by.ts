import { survivesCarrierBy } from '#lib/core/rules/jinxes/jinx-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'survivesCarrierBy',
	about:
		'The jinx partner whose jinx keeps `seat` alive though its host died, or null when none does.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return survivesCarrierBy(at.game, seat as string, at.characters);
	}
};
