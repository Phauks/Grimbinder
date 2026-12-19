import { carriesDemonToken } from '#lib/core/rules/abilities/death-causes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'carriesDemonToken',
	about:
		"Whether `seat` holds a Demon that no seat's character is now (Lil' Monsta's Is The Demon), so it registers as the Demon.",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return carriesDemonToken(at.game, seat as string, at.characters);
	}
};
