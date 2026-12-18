import { arbitraryDeathsTonight } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'arbitraryDeathsTonight',
	about:
		'Whether deaths tonight are arbitrary because `changer` made `seat` a second living Demon, by a jinx.',
	game: true,
	args: { changer: { kind: 'character' }, seat: { kind: 'seat' } },
	run: (input, { changer, seat }) => {
		const at = gameOf(input);
		return arbitraryDeathsTonight(at.game, changer as string, seat as string, at.characters);
	}
};
