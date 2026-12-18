import { reincarnatedBy } from '#lib/core/rules/abilities/reincarnation.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'reincarnatedBy',
	about: 'The character (the Hindu) that offers the dead `seat` a rebirth now, or null.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return reincarnatedBy(at.game, seat as string, at.characters);
	}
};
