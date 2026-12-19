import { notDeclared } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'notDeclared',
	about: "Whether a jinx on the script says the Storyteller doesn't declare `character` in play.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return notDeclared(at.game, character as string, at.characters);
	}
};
