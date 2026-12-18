import { arbitraryDeathsTonight } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'arbitraryDeathsTonight',
	about:
		'Whether deaths tonight are arbitrary because `changer` made `seatId` a second living Demon, by a jinx.',
	game: true,
	args: { changer: { kind: 'character' }, seatId: { kind: 'seat' } },
	run: (input, { changer, seatId }) => {
		const at = gameOf(input);
		return arbitraryDeathsTonight(at.game, changer as string, seatId as string, at.characters);
	}
};
