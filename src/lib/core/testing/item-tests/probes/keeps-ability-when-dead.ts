import { keepsAbilityWhenDead } from '#lib/core/rules/abilities/dead-characters.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'keepsAbilityWhenDead',
	about: 'Whether dead `seat` keeps their ability (a Vigormortis kill, a jinx).',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return keepsAbilityWhenDead(at.game, seat as string, at.characters);
	}
};
