import { rebirthOf } from '#lib/core/rules/abilities/reincarnation.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'rebirthOf',
	about: 'The character whose rebirth the dead `seat` is due, a Demon included, or null when none.',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return rebirthOf(at.game, seat as string, at.characters);
	}
};
