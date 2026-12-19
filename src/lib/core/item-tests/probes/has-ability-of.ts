import { hasAbilityOf } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'hasAbilityOf',
	about: "Whether `seat` has `character`'s ability now, its own or gained, and it works.",
	game: true,
	args: { seat: { kind: 'seat' }, character: { kind: 'character' } },
	run: (input, { seat, character }) => {
		const at = gameOf(input);
		return hasAbilityOf(at.game, seat as string, character as string, at.characters);
	}
};
