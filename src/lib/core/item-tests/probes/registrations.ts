import { registrations } from '#lib/core/rules/abilities/registration.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'registrations',
	about:
		'Each seat that may register as other than it is: { seatId, alignments, types, ... }; to the ability of `viewer` when given.',
	game: true,
	args: { viewer: { kind: 'character', optional: true } },
	run: (input, { viewer }) => {
		const at = gameOf(input);
		return registrations(at.game, at.characters, viewer as string | undefined);
	}
};
