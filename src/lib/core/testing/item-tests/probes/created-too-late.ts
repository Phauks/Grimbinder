import { createdTooLate } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'createdTooLate',
	about:
		"The characters `changer`'s ability may no longer create now, by a jinx (the Leviathan after day 5).",
	game: true,
	args: { changer: { kind: 'character' } },
	run: (input, { changer }) => {
		const at = gameOf(input);
		return createdTooLate(at.game, changer as string, at.characters);
	}
};
