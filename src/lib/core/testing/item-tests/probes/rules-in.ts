import { rulesIn } from '#lib/core/data/rules/index.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'rulesIn',
	about:
		"`character`'s rules block in the game, with its optional rule's parts in place when the game turned it on; null when none.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return rulesIn(at.game, character as string, at.characters);
	}
};
