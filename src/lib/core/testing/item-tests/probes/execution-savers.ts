import { executionSavers } from '#lib/core/rules/abilities/protection.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'executionSavers',
	about:
		"What may save `seat` from execution, for the Execution sheet's Saved by: { source, problem? }, those that apply first.",
	game: true,
	args: { seat: { kind: 'seat' } },
	run: (input, { seat }) => {
		const at = gameOf(input);
		return executionSavers(at.game, seat as string, at.characters);
	}
};
