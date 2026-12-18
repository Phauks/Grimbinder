import { registrations } from '#lib/core/rules/abilities/registration.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'registrations',
	about:
		'Each seat that may register as something it is not, to `viewer` (a character) when given: { seatId, source, alignments?, types?, ... }.',
	game: true,
	args: { viewer: { kind: 'character', optional: true } },
	run: (input, { viewer }) => {
		const at = gameOf(input);
		return registrations(at.game, at.characters, viewer as string | undefined);
	}
};
