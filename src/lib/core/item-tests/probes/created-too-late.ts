import { createdTooLate } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'createdTooLate',
	about:
		'The characters `changer` may no longer make a player now, by a jinx with a day limit; [] when none.',
	game: true,
	args: { changer: { kind: 'character' } },
	run: (input, { changer }) => {
		const at = gameOf(input);
		return createdTooLate(at.game, changer as string, at.characters);
	}
};
