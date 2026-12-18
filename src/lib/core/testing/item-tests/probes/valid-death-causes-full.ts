import { validDeathCauses } from '#lib/core/rules/abilities/death-causes.ts';
import { gameOf, type Probe } from './probe.ts';

/** `validDeathCauses` answers with cause ids; this one keeps each cause whole. */
export const probe: Probe = {
	id: 'validDeathCausesFull',
	about:
		'The causes `seat` may die by now, each in full: { cause, kind, gained?, flags }; `day` for a death by day.',
	game: true,
	args: { seat: { kind: 'seat' }, day: { kind: 'boolean', optional: true } },
	run: (input, { seat, day }) => {
		const at = gameOf(input);
		return validDeathCauses(at.game, seat as string, at.characters, {
			day: (day as boolean | undefined) ?? false
		});
	}
};
