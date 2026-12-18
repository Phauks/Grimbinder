import { characterChanger } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'characterChanger',
	about: 'The seat that changes players into other characters as `character` tonight, or null.',
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return characterChanger(at.game, character as string, at.characters);
	}
};
