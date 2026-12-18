import { thinksPartnerSetup } from '#lib/core/rules/jinxes/jinx-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'thinksPartnerSetup',
	about:
		'The character whose setup change `seat` holds by a jinx because they think they are it, or null.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return thinksPartnerSetup(at.game, seat as string, at.characters);
	}
};
