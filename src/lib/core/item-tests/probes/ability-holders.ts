import { abilityHolders } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'abilityHolders',
	about: "The seats that hold `character`'s ability, as their own or gained.",
	game: true,
	args: { character: { kind: 'character' } },
	run: (input, { character }) => {
		const at = gameOf(input);
		return abilityHolders(at.game, character as string, at.characters);
	}
};
