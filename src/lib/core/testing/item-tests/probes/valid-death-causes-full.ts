import { validDeathCauses } from '#lib/core/rules/abilities/death-causes.ts';
import { gameOf, type Probe } from './probe.ts';

/** `validDeathCauses` in full; the `validDeathCauses` probe keeps only the cause ids. */
export const probe: Probe = {
	id: 'validDeathCauses.full',
	about:
		'The causes `seat` may die by now, in full ({ cause, flags, ... }); `day` for a death by day.',
	game: true,
	args: { seat: { kind: 'seat' }, day: { kind: 'boolean', optional: true } },
	run: (input, { seat, day }) => {
		const at = gameOf(input);
		return validDeathCauses(at.game, seat as string, at.characters, {
			day: (day as boolean | undefined) ?? false
		});
	}
};
