import { registrations } from '#lib/core/rules/abilities/registration.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'registrations',
	about:
		'Each player who might register as other than they are ({ seatId, alignments, types, source }), to `viewer` when given.',
	game: true,
	args: { viewer: { kind: 'character', optional: true } },
	run: (input, { viewer }) => {
		const at = gameOf(input);
		return registrations(at.game, at.characters, viewer as string | undefined);
	}
};
