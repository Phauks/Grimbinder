import { executionSavers } from '#lib/core/rules/abilities/protection.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'executionSavers',
	about:
		'The abilities that might save `seat` from execution now: { source, problem? }, `problem` saying why one can\'t ("impaired", "not-this-player").',
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return executionSavers(at.game, seat as string, at.characters);
	}
};
