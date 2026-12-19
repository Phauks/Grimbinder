import { gainedPartnerJinx } from '#lib/core/rules/jinxes/jinx-effects.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gainedPartnerJinx',
	about:
		'The jinx `seat` takes on with an ability they gained (a Philosopher who chose the Bounty Hunter): { owner, partner, ... }, or null.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return gainedPartnerJinx(at.game, seat as string, at.characters);
	}
};
