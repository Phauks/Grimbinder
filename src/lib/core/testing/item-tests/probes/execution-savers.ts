import { executionSavers } from '#lib/core/rules/abilities/protection.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'executionSavers',
	about:
		"What may save `seatId` from execution, for the Execution sheet's Saved by: { source, problem? }, those that apply first.",
	game: true,
	args: { seatId: { kind: 'seat' } },
	run: (input, { seatId }) => {
		const at = gameOf(input);
		return executionSavers(at.game, seatId as string, at.characters);
	}
};
