import { alsoBecomes } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'alsoBecomes',
	about:
		'The character type a player who `changer` makes `character` also chooses to become instead, by a jinx (such as "minion"); null when none.',
	game: true,
	args: { changer: { kind: 'character' }, character: { kind: 'character' } },
	run: (input, { changer, character }) => {
		const at = gameOf(input);
		return alsoBecomes(at.game, changer as string, character as string, at.characters);
	}
};
