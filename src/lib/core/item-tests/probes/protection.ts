import { protection } from '#lib/core/rules/abilities/protection.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'protection',
	about:
		'What protects `seat` from a death `by` ("demon", "execution", ...), by `killer` when given: its source, "override", or null.',
	game: true,
	args: {
		seat: { kind: 'seat' },
		by: { kind: 'text' },
		killer: { kind: 'character', optional: true }
	},
	run: (input, { seat, by, killer }) => {
		const at = gameOf(input);
		return protection(
			at.game,
			seat as string,
			at.characters,
			by as Parameters<typeof protection>[3],
			killer as string | undefined
		);
	}
};
