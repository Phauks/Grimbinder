import { validDeathCauses } from '#lib/core/rules/abilities/death-causes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'validDeathCauses',
	about: 'The causes `seat` may die by now, by cause id; `day` for a death by day.',
	game: true,
	args: { seat: { kind: 'seat' }, day: { kind: 'boolean', optional: true } },
	run: (input, { seat, day }) => {
		const at = gameOf(input);
		return validDeathCauses(at.game, seat as string, at.characters, {
			day: (day as boolean | undefined) ?? false
		}).map((c) => c.cause);
	}
};
