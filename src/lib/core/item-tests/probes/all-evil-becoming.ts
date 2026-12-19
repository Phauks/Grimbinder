import { allEvilBecoming } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'allEvilBecoming',
	about:
		'The seats that also become `created` when `changer` creates it, by a jinx (every evil player becomes Legion); [] when none.',
	game: true,
	args: { changer: { kind: 'character' }, created: { kind: 'character' } },
	run: (input, { changer, created }) => {
		const at = gameOf(input);
		return allEvilBecoming(at.game, changer as string, created as string, at.characters);
	}
};
