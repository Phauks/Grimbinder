import { afterDeath } from '#lib/core/rules/day/nominations.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'afterDeath',
	about: 'What a dead `seat` may still do by its ability: { nominations, votes }, or null.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return afterDeath(at.game, seat as string, at.characters);
	}
};
