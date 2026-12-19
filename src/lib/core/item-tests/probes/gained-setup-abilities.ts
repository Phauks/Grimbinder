import { gainedSetupAbilities } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'gainedSetupAbilities',
	about:
		"The characters whose ability a player has that change setup as if in play (the Alchemist's Minion), as characters.",
	game: true,
	args: {},
	run: (input) => {
		const at = gameOf(input);
		return gainedSetupAbilities(at.game, at.characters);
	}
};
