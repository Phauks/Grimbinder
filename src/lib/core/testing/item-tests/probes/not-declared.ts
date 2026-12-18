import { notDeclared } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'notDeclared',
	about: "Whether a jinx on the script says the Storyteller doesn't declare `characterId` in play.",
	game: true,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => {
		const at = gameOf(input);
		return notDeclared(at.game, characterId as string, at.characters);
	}
};
