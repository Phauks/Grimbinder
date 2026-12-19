import { abilityGivers } from '#lib/core/rules/abilities/gained-abilities.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'abilityGivers',
	about: 'The characters whose ability may give `seat` an ability the Storyteller picks.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return abilityGivers(at.game, seat as string, at.characters);
	}
};
